'use strict';

/**
 * Integration tests for UserService against a real PostgreSQL database.
 *
 * Requires a running PostgreSQL instance with credentials matching
 * the [development] profile in .cdsrc.json.
 *
 * Run: npm test
 */

const cds = require('@sap/cds');

describe('UserService', () => {
    let adminUser, regularUser;

    const GET    = (url, user) => cds.test.GET(url, { auth: user });
    const POST   = (url, body, user) => cds.test.POST(url, body, { auth: user });
    const PATCH  = (url, body, user) => cds.test.PATCH(url, body, { auth: user });
    const DELETE = (url, user) => cds.test.DELETE(url, { auth: user });

    beforeAll(async () => {
        await cds.test('serve').run('srv/');
        adminUser   = { username: 'jay.mukherjee@tarento.com', password: 'Tarento@1234' };
        regularUser = { username: 'jay.mukherjee@tarento.com',   password: 'admin123'  };
    });

    // ── CREATE ─────────────────────────────────────────────────────────────
    describe('CREATE /api/Users', () => {
        it('admin can create a new user', async () => {
            const { status, data } = await POST('/api/Users', {
                name: 'Test User',
                emailid: 'testcreate@example.com',
                role: 'user',
                active: true
            }, adminUser);
            expect(status).toBe(201);
            expect(data.emailid).toBe('testcreate@example.com');
        });

        it('user cannot create records', async () => {
            const { status } = await POST('/api/Users', {
                name: 'Bad Actor',
                emailid: 'badactor@example.com',
                role: 'user'
            }, regularUser).catch(e => e.response);
            expect(status).toBe(403);
        });

        it('rejects invalid role values', async () => {
            const { status } = await POST('/api/Users', {
                name: 'Bad Role',
                emailid: 'badrole@example.com',
                role: 'superuser'
            }, adminUser).catch(e => e.response);
            expect(status).toBe(400);
        });

        it('rejects duplicate email', async () => {
            const { status } = await POST('/api/Users', {
                name: 'Alice Duplicate',
                emailid: 'jay.mukherjee@tarento.com',
                role: 'admin'
            }, adminUser).catch(e => e.response);
            expect(status).toBe(409);
        });
    });

    // ── READ ───────────────────────────────────────────────────────────────
    describe('READ /api/Users', () => {
        it('admin can read all users', async () => {
            const { status, data } = await GET('/api/Users', adminUser);
            expect(status).toBe(200);
            expect(data.value.length).toBeGreaterThan(0);
        });

        it('user can only read own record', async () => {
            const { status, data } = await GET(
                "/api/Users?$filter=emailid eq 'bob@example.com'",
                regularUser
            );
            expect(status).toBe(200);
            expect(data.value.every(u => u.emailid === 'bob@example.com')).toBe(true);
        });
    });

    // ── currentUser function ───────────────────────────────────────────────
    describe('GET /api/currentUser()', () => {
        it('returns own profile for admin', async () => {
            const { status, data } = await GET('/api/currentUser()', adminUser);
            expect(status).toBe(200);
            expect(data.emailid).toBe('jay.mukherjee@tarento.com');
        });

        it('returns own profile for regular user', async () => {
            const { status, data } = await GET('/api/currentUser()', regularUser);
            expect(status).toBe(200);
            expect(data.emailid).toBe('shalu.singh@tarento.com');
        });
    });
});
