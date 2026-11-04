const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret-test-secret-123';
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || Buffer.alloc(32, 7).toString('base64');

// ── Prisma simulado para el acceso de soporte ──
const db = { settings: new Map(), users: [] };
const prismaMock = {
    globalSettings: {
        findUnique: async ({ where }) => (db.settings.has(where.key) ? { key: where.key, value: db.settings.get(where.key) } : null),
        upsert: async ({ where, update }) => { db.settings.set(where.key, update.value); return {}; },
        updateMany: async ({ where, data }) => {
            if (db.settings.get(where.key) !== where.value) return { count: 0 };
            db.settings.set(where.key, data.value); return { count: 1 };
        },
    },
    user: {
        findUnique: async ({ where }) => db.users.find(u => (where.id ? u.id === where.id : u.email === where.email)) || null,
        create: async ({ data }) => { const u = { id: `u${db.users.length + 1}`, tokenVersion: 0, ...data }; db.users.push(u); return u; },
        update: async ({ where, data }) => {
            const u = db.users.find(x => x.id === where.id);
            if (data.tokenVersion?.increment) u.tokenVersion += data.tokenVersion.increment;
            return u;
        },
    },
};
const p = require.resolve('../src/lib/prisma', { paths: [__dirname] });
require.cache[p] = { id: p, filename: p, loaded: true, exports: prismaMock };

const crypto = require('../src/services/fieldCrypto');
const support = require('../src/services/supportAccess');

const hook = crypto.extension.query.$allModels.$allOperations;
const store = [];
const fakeQuery = (rows) => async (args) => { store.push(args); return rows ?? args.data; };

test('los campos sensibles se guardan cifrados y se leen en claro', async () => {
    store.length = 0;
    const out = await hook({ model: 'User', operation: 'update', args: { where: { id: '1' }, data: { phone: '600111222', name: 'Ana' } }, query: fakeQuery() });
    const saved = store[0].data;
    assert.ok(saved.phone.startsWith(crypto.PREFIX), 'el teléfono se guarda cifrado');
    assert.ok(!saved.phone.includes('600111222'));
    assert.strictEqual(saved.name, 'Ana', 'el nombre no se cifra');
    assert.strictEqual(out.phone, '600111222', 'quien lee recibe el valor en claro');
});

test('el importe de la nómina va cifrado en amountEnc y la columna numérica queda a 0', async () => {
    store.length = 0;
    await hook({ model: 'Payroll', operation: 'create', args: { data: { amount: 1834.5, month: 'enero', year: 2026 } }, query: fakeQuery() });
    const saved = store[0].data;
    assert.strictEqual(saved.amount, 0);
    assert.ok(saved.amountEnc.startsWith(crypto.PREFIX));
    const read = await hook({ model: 'Payroll', operation: 'findMany', args: { select: { amount: true } }, query: fakeQuery([{ amount: 0, amountEnc: saved.amountEnc }]) });
    assert.deepStrictEqual(read, [{ amount: 1834.5 }]);
    assert.strictEqual(store[1].select.amountEnc, true, 'si se pide el importe se trae también el cifrado');
});

test('relaciones incluidas desde otros modelos también se descifran', async () => {
    const enc = crypto.encryptData('User', { address: 'Calle Mayor 1' }).address;
    const rows = await hook({ model: 'Fichaje', operation: 'findMany', args: {}, query: fakeQuery([{ id: 'f1', user: { address: enc } }]) });
    assert.strictEqual(rows[0].user.address, 'Calle Mayor 1');
});

test('datos antiguos en claro se siguen leyendo y no se cifran dos veces', () => {
    assert.deepStrictEqual(crypto.decryptDeep({ phone: '600' }), { phone: '600' });
    const once = crypto.encryptData('User', { phone: '600' }).phone;
    assert.strictEqual(crypto.encryptData('User', { phone: once }).phone, once);
});

test('acceso de soporte: código de un solo uso, con caducidad y revocable', async () => {
    const { code, until } = await support.grant({ adminId: 'admin', hours: 2, reason: 'Revisar informes' });
    assert.match(code, /^XYON-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    assert.ok(new Date(until) > new Date());
    const state = await support.getState();
    assert.ok(!JSON.stringify(state).includes(code.replace(/-/g, '')), 'el código no se guarda en claro');
    assert.strictEqual(await support.redeem('XYON-AAAA-BBBB-CCCC'), null, 'un código erróneo no entra');
    const user = await support.redeem(code.toLowerCase());
    assert.strictEqual(user.email, support.SUPPORT_EMAIL);
    assert.strictEqual(user.active, false, 'la cuenta técnica está dada de baja: no sale en listados');
    assert.strictEqual(await support.redeem(code), null, 'el código solo vale una vez');
    const tv = user.tokenVersion;
    await support.revoke({ adminId: 'admin' });
    assert.strictEqual(support.isActive(await support.getState()), false);
    assert.strictEqual(db.users[0].tokenVersion, tv + 1, 'revocar cierra la sesión abierta');
});

test('el acceso de soporte dura como máximo 72 h', async () => {
    const { hours } = await support.grant({ adminId: 'admin', hours: 500, reason: 'Migración' });
    assert.strictEqual(hours, support.MAX_HOURS);
});

test('dos canjes simultáneos del mismo código: solo entra uno', async () => {
    const { code } = await support.grant({ adminId: 'admin', hours: 1, reason: 'Carrera de canje' });
    const results = await Promise.all([support.redeem(code), support.redeem(code), support.redeem(code)]);
    assert.strictEqual(results.filter(Boolean).length, 1);
});

test('el soporte no puede dejarse una puerta abierta: usuarios, invitaciones y ajustes solo en lectura', () => {
    const b = support.isBlockedForSupport;
    assert.ok(b('POST', '/admin/users') && b('PUT', '/admin/users/abc') && b('DELETE', '/admin/users/abc'));
    assert.ok(b('POST', '/admin/users/abc/mfa/reset') && b('POST', '/admin/invites') && b('PUT', '/admin/settings'));
    assert.ok(b('GET', '/admin/support-access') && b('POST', '/admin/export') && b('POST', '/users/change-password'));
    assert.ok(!b('GET', '/admin/users') && !b('GET', '/admin/settings'));
});

test('el soporte solo consulta: no puede tocar fichajes, ausencias, plantillas ni horarios', () => {
    const b = support.isBlockedForSupport;
    assert.ok(b('POST', '/fichajes/manual') && b('PUT', '/fichajes/manual/1') && b('DELETE', '/fichajes/manual/1'));
    assert.ok(b('PATCH', '/fichaje-adjustments/1/approve') && b('PUT', '/admin/vacations/1/status'));
    assert.ok(b('PUT', '/admin/email-templates/1') && b('POST', '/department-schedules') && b('POST', '/admin/news'));
    assert.ok(!b('GET', '/fichajes/history') && !b('POST', '/auth/logout') && !b('PUT', '/notifications/1/read'));
});
