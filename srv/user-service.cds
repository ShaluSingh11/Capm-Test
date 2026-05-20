using { Users_table } from '../db/schema';

/**
 * UserService — OData v4 service exposing Users_table over /api
 *
 * Authorization is driven entirely by XSUAA JWT scopes — no DB user lookup.
 *
 * Role → Scope mapping (set in BTP Cockpit via role collections):
 *   admin  → capm-postgres-app.admin  → full CRUD on all records
 *   user   → capm-postgres-app.user   → READ only on all records
 *
 * No BTP user needs a row in Users_table to authenticate or be authorized.
 * Users_table is business data only (a directory of known users), not an identity store.
 */
@path: '/api'
service UserService @(requires: 'authenticated-user') {

    @(restrict: [
        { grant: ['READ', 'CREATE', 'UPDATE', 'DELETE'], to: 'admin' },
        { grant: ['READ'],                               to: 'user'  }
    ])
    entity Users as projection on Users_table {
        key id,
            name,
            emailid,
            role,
            active,
            createdAt,
            updatedAt
    };

    /**
     * Returns the identity of the currently authenticated user
     * directly from the JWT token — no database lookup required.
     */
    type UserInfo {
        id      : String;
        isAdmin : Boolean;
        isUser  : Boolean;
    };

    @(requires: 'authenticated-user')
    function currentUser() returns UserInfo;
}
