/**
 * Core data model for the CAPM PostgreSQL application.
 *
 * The PostgreSQL schema 'CaP_Postgres' is configured via credentials in .cdsrc.json.
 * The entity 'Users_table' maps to the table of the same name inside that schema.
 *
 * Fields createdAt / updatedAt are managed by CAP runtime annotations:
 *   @cds.on.insert  — set once on INSERT
 *   @cds.on.update  — refreshed on every UPDATE
 */

entity Users_table {
    key id        : UUID       @cds.on.insert: $uuid;
    name          : String(100) not null;
    emailid       : String(255) not null;
    role          : String(20);  // informational only — auth uses XSUAA JWT scopes
    active        : Boolean     not null default true;
    createdAt     : Timestamp   @cds.on.insert: $now;
    updatedAt     : Timestamp   @cds.on.insert: $now  @cds.on.update: $now;
}
