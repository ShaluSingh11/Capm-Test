'use strict';

const cds = require('@sap/cds');
const LOG = cds.log('user-service');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

module.exports = class UserService extends cds.ApplicationService {

    async init() {
        const { Users } = this.entities;

        // ── Email Format Validation ────────────────────────────────────────────
        // Runs before CREATE and UPDATE. Only admins can reach these operations
        // (enforced by @restrict in user-service.cds), so no role check needed here.
        this.before(['CREATE', 'UPDATE'], Users, (req) => {
            const { emailid } = req.data;
            if (emailid !== undefined && !EMAIL_RE.test(emailid)) {
                return req.error(400, `'${emailid}' is not a valid email address.`);
            }
        });

        // ── Default active = true on CREATE ────────────────────────────────────
        this.before('CREATE', Users, (req) => {
            if (req.data.active === undefined) req.data.active = true;
        });

        // ── Duplicate Email Guard ──────────────────────────────────────────────
        this.before('CREATE', Users, async (req) => {
            const { emailid } = req.data;
            if (!emailid) return;
            const [existing] = await SELECT.from(Users).columns('id').where({ emailid });
            if (existing) {
                return req.error(409, `A user with email '${emailid}' already exists.`);
            }
        });

        // ── Audit Logging ──────────────────────────────────────────────────────
        this.after(['CREATE', 'UPDATE', 'DELETE'], Users, (data, req) => {
            const id = Array.isArray(data)
                ? data.map(d => d.id).join(',')
                : (data?.id ?? req.params?.[0]?.id);
            LOG.info(`[${req.event}] by='${req.user.id}' target='${id}'`);
        });

        // ── currentUser ────────────────────────────────────────────────────────
        // Reads identity directly from the JWT token.
        // No database query — works for every authenticated user
        // regardless of whether they have a row in Users_table.
        this.on('currentUser', (req) => {
            return {
                id:      req.user.id,
                isAdmin: req.user.is('admin'),
                isUser:  req.user.is('user')
            };
        });

        return super.init();
    }
};
