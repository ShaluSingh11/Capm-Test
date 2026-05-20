# CAPM PostgreSQL Application — SAP BTP Cloud Foundry

Enterprise-grade SAP CAP (Cloud Application Programming Model) Node.js application with PostgreSQL, XSUAA authentication, role-based access control, and full BTP Cloud Foundry deployment support.

---

## Architecture Overview

```
Browser / API Client
       │
       ▼
┌──────────────────┐        ┌────────────────────┐
│  SAP Approuter   │──────►│  CAP Node.js Srv   │──── PostgreSQL
│  (auth gateway)  │  JWT  │  /api (OData v4)   │     (CaP_Postgres
└──────────────────┘       └────────────────────┘      schema)
       │                            │
       └────── XSUAA ───────────────┘
```

| Component       | Technology                        |
|-----------------|-----------------------------------|
| Runtime         | Node.js 18+                       |
| Framework       | SAP CAP (`@sap/cds` v8)           |
| Database        | PostgreSQL (`@cap-js/postgres`)   |
| Auth gateway    | SAP Approuter v16                 |
| Auth provider   | SAP XSUAA                         |
| Deployment      | SAP BTP Cloud Foundry + MTA       |

---

## Project Structure

```
capm-postgres-app/
├── app/
│   └── approuter/
│       ├── package.json        ← Approuter npm manifest
│       └── xs-app.json         ← Route definitions
├── db/
│   ├── schema.cds              ← Entity / data model
│   └── data/
│       └── Users_table.csv     ← Seed data (loaded on cds deploy)
├── srv/
│   ├── user-service.cds        ← Service definition + RBAC annotations
│   └── user-service.js         ← Custom handlers (validation, guards)
├── test/
│   └── user-service.test.js    ← Jest integration tests
├── .cdsrc.json                 ← CAP runtime config (dev + prod profiles)
├── mta.yaml                    ← BTP multi-target application descriptor
├── package.json
├── xs-security.json            ← XSUAA scopes, roles, role-collections
└── README.md
```

---

## Data Model

PostgreSQL schema: **`CaP_Postgres`**  
Table name: **`Users_table`**

| Column      | Type         | Notes                              |
|-------------|-------------|-------------------------------------|
| id          | UUID         | Primary key, auto-generated         |
| name        | VARCHAR(100) | NOT NULL                            |
| emailid     | VARCHAR(255) | NOT NULL, unique enforced in handler|
| role        | VARCHAR(20)  | `admin` or `user`; default `user`   |
| active      | BOOLEAN      | NOT NULL; default `true`            |
| createdAt   | TIMESTAMP    | Set on INSERT                       |
| updatedAt   | TIMESTAMP    | Set on INSERT; refreshed on UPDATE  |

---

## RBAC — How It Works

### Scopes (defined in `xs-security.json`)

| Scope                        | Purpose                          |
|------------------------------|----------------------------------|
| `capm-postgres-app.admin`    | Full CRUD on all records         |
| `capm-postgres-app.user`     | Read + Update own record only    |

### CAP Authorization Annotations (`srv/user-service.cds`)

```cds
@(restrict: [
  { grant: ['READ','CREATE','UPDATE','DELETE'], to: 'admin' },
  { grant: ['READ','UPDATE'], to: 'user', where: 'emailid = $user' }
])
entity Users as projection on Users_table;
```

`$user` resolves to `req.user.id` at runtime — the authenticated user's login name (email in XSUAA).

### Runtime Guards (`srv/user-service.js`)

| Guard                   | Trigger                              | HTTP Error |
|-------------------------|--------------------------------------|------------|
| Role validation         | CREATE / UPDATE with invalid role    | 400        |
| Email format check      | CREATE / UPDATE with bad email       | 400        |
| Duplicate email         | CREATE with existing email           | 409        |
| Role escalation         | Non-admin tries to change `role`     | 403        |
| Last admin delete       | DELETE that would remove last admin  | 409        |
| Last admin deactivate   | UPDATE sets last admin `active=false`| 409        |

---

## Prerequisites

| Tool                      | Version  |
|---------------------------|----------|
| Node.js                   | >= 18    |
| `@sap/cds-dk`             | >= 8     |
| Cloud Foundry CLI (`cf`)  | >= 8     |
| MTA Build Tool (`mbt`)    | >= 1.2   |
| PostgreSQL (local dev)    | >= 14    |

Install global tooling:
```bash
npm install -g @sap/cds-dk mbt
```

---

## Local Development Setup

### 1. Install Dependencies

```bash
cd capm-postgres-app
npm install
cd app/approuter && npm install && cd ../..
```

### 2. Start a Local PostgreSQL Instance

Using Docker (recommended):
```bash
docker run -d \
  --name capm-pg \
  -e POSTGRES_DB=capm_dev \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -p 5432:5432 \
  postgres:16-alpine
```

Or update `.cdsrc.json` `[development].requires.db.credentials` to point at your existing PostgreSQL instance.

### 3. Deploy Schema + Seed Data

```bash
npm run deploy:db
# Equivalent to: cds deploy --to postgres
```

This will:
- Create the `CaP_Postgres` schema if it doesn't exist
- Create the `Users_table` table
- Load seed data from `db/data/Users_table.csv`

### 4. Start the CAP Server (with mocked auth)

```bash
npm run watch
# or: cds watch
```

Server listens on http://localhost:4004

### 5. Test the API Locally

CAP's mocked auth uses HTTP Basic credentials defined in `.cdsrc.json`:

```bash
# As admin — read all users
curl -u jay.mukherjee@tarento.com:Tarento@1234 \
  http://localhost:4004/api/Users

# As admin — create a user
curl -u jay.mukherjee@tarento.com:Tarento@1234 -X POST \
  -H "Content-Type: application/json" \
  -d '{"name":"New User","emailid":"new@example.com","role":"user"}' \
  http://localhost:4004/api/Users

# As admin — update a user
curl -u jay.mukherjee@tarento.com:Tarento@1234 -X PATCH \
  -H "Content-Type: application/json" \
  -d '{"name":"Updated Name"}' \
  http://localhost:4004/api/Users(b4a1c2d3-e5f6-7890-abcd-ef1234567890)

# As admin — delete a user
curl -u jay.mukherjee@tarento.com:Tarento@1234 -X DELETE \
  http://localhost:4004/api/Users(f8e5a6b7-c9d0-1234-ef01-345678901234)

# As user — read own record only
curl -u bob@example.com:user123 \
  "http://localhost:4004/api/Users?%24filter=emailid%20eq%20'bob%40example.com'"

# As user — get current user profile
curl -u bob@example.com:user123 \
  http://localhost:4004/api/currentUser()

# As user — update own record (permitted)
curl -u bob@example.com:user123 -X PATCH \
  -H "Content-Type: application/json" \
  -d '{"name":"Bob Updated"}' \
  "http://localhost:4004/api/Users(c5b2d3e4-f6a7-8901-bcde-f12345678901)"

# As user — attempt to read all (should return 403)
curl -u bob@example.com:user123 \
  http://localhost:4004/api/Users

# As user — attempt to change role (should return 403)
curl -u bob@example.com:user123 -X PATCH \
  -H "Content-Type: application/json" \
  -d '{"role":"admin"}' \
  "http://localhost:4004/api/Users(c5b2d3e4-f6a7-8901-bcde-f12345678901)"
```

---

## Running Tests

```bash
npm test
```

Tests use an in-memory SQLite database — no PostgreSQL required.

---

## SAP BTP Cloud Foundry Deployment

### Step 1: Login to BTP Cloud Foundry

```bash
cf login -a https://api.cf.<region>.hana.ondemand.com \
  -u <your-email> \
  -p <your-password> \
  -o <org-name> \
  -s <space-name>
```

### Step 2: Verify the PostgreSQL Service Instance Exists

```bash
cf services
# Should list a service instance named 'postgres'
```

If it doesn't exist, create it (example for AWS PostgreSQL hyperscaler):
```bash
cf create-service postgresql-db trial postgres
```

> **Important:** Update `mta.yaml` `resources.capm-postgres-db.parameters.service-name` if your instance has a different name.

### Step 3: Build the MTA Archive

```bash
mbt build -t mta_archives
```

This runs `cds build --production` and packages all modules into a `.mtar` file.

### Step 4: Deploy to BTP

```bash
cf deploy mta_archives/capm-postgres-app_1.0.0.mtar
```

The deployer module automatically runs `cds deploy --to postgres` as a CF task, creating the `CaP_Postgres` schema and `Users_table` and loading seed data.

### Step 5: Verify Deployment

```bash
cf apps
# Should list: capm-postgres-srv, capm-postgres-approuter

cf logs capm-postgres-srv --recent
```

Get the Approuter URL:
```bash
cf app capm-postgres-approuter | grep routes
```

---

## Assigning Role Collections in BTP

After deployment, assign the generated role collections to users in the BTP cockpit:

1. Open **SAP BTP Cockpit** → your subaccount
2. Navigate to **Security → Role Collections**
3. You will see two new role collections:
   - `CAPM_Admin` — maps to scope `capm-postgres-app-<org>-<space>.admin`
   - `CAPM_User`  — maps to scope `capm-postgres-app-<org>-<space>.user`

4. Click `CAPM_Admin` → **Edit** → **Users** tab → **Add Users**
   - Enter the user's email (IDP user)
   - Save

5. Repeat for `CAPM_User`

> Users need the role collection that matches their intended access level. A user with **no role collection** will receive **403 Forbidden** on all API calls.

---

## API Reference

Base URL (local): `http://localhost:4004/api`  
Base URL (BTP): `https://<approuter-url>/api`

### OData v4 Metadata

```
GET /api/$metadata
```

### Users Entity

| Operation | Method | URL                          | Role Required |
|-----------|--------|------------------------------|---------------|
| List all  | GET    | `/api/Users`                 | admin         |
| Read own  | GET    | `/api/Users?$filter=...`     | user          |
| Read by ID| GET    | `/api/Users({id})`           | admin / user* |
| Create    | POST   | `/api/Users`                 | admin         |
| Update    | PATCH  | `/api/Users({id})`           | admin / user* |
| Delete    | DELETE | `/api/Users({id})`           | admin         |

\* `user` role is restricted to records where `emailid` matches the authenticated user's login.

### Custom Function

| Operation           | Method | URL                  | Role Required        |
|---------------------|--------|----------------------|----------------------|
| Get my profile      | GET    | `/api/currentUser()` | authenticated-user   |

### OData Query Examples

```bash
# Filter by active users
GET /api/Users?$filter=active eq true

# Select specific fields
GET /api/Users?$select=id,name,emailid,role

# Order by name
GET /api/Users?$orderby=name asc

# Pagination
GET /api/Users?$top=10&$skip=0

# Count
GET /api/Users/$count
```

---

## Environment Variables Reference

| Variable           | Used By    | Purpose                                    |
|--------------------|------------|--------------------------------------------|
| `NODE_ENV`         | CAP        | Activates `[production]` profile on BTP    |
| `CDS_ENV`          | CAP        | Override active profile (e.g. `test`)      |
| `VCAP_SERVICES`    | CAP / CF   | Auto-injected by CF with service bindings  |

---

## Troubleshooting

### `cds deploy` fails with connection refused
Ensure PostgreSQL is running and credentials in `.cdsrc.json` `[development]` match.

### 403 on all API calls after BTP deployment
The user has no role collection assigned. See [Assigning Role Collections](#assigning-role-collections-in-btp).

### `$user` filter not working as expected
Verify that the XSUAA token's `login_name` claim matches the `emailid` stored in `Users_table`. The value of `$user` is `req.user.id`, which CAP reads from the XSUAA JWT's `user_name` / `login_name` field.

### Schema not created on BTP
Check the deployer task logs:
```bash
cf tasks capm-postgres-db-deployer
cf logs capm-postgres-db-deployer --recent
```
#   C a p m - T e s t  
 