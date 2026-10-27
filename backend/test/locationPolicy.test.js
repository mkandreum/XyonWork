const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret-test-secret-123';

// ── Prisma simulado (ajustes, usuarios, fichajes) antes de cargar el servicio y el controlador ──
const db = { settings: new Map(), users: [], fichajes: [] };
const prismaMock = {
    globalSettings: {
        findUnique: async ({ where }) => (db.settings.has(where.key) ? { key: where.key, value: db.settings.get(where.key) } : null),
        upsert: async ({ where, update }) => { db.settings.set(where.key, update.value); return { key: where.key, value: update.value }; },
        count: async ({ where }) => [...db.settings.keys()].filter(k => k.startsWith(where.key.startsWith)).length,
    },
    user: { findUnique: async ({ where }) => db.users.find(u => u.id === where.id) || null },
    fichaje: {
        findMany: async () => [],
        findFirst: async () => null,
        create: async ({ data }) => { const row = { id: `f${db.fichajes.length + 1}`, ...data }; db.fichajes.push(row); return row; },
    },
    departmentShift: { findMany: async () => [] },
    $executeRaw: async () => 1,
    $transaction: async (fn) => fn(prismaMock),
};
const mockModule = (rel, exports) => {
    const p = require.resolve(rel, { paths: [__dirname] });
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
mockModule('../src/lib/prisma', prismaMock);
mockModule('../src/services/auditService', { logAudit: async () => ({}), AUDIT_ACTIONS: new Proxy({}, { get: (_, k) => String(k) }) });
const published = [];
mockModule('../src/services/realtime', { publish: (...a) => { published.push(a); return 1; } });

const policy = require('../src/services/locationPolicyService');
const ctrl = require('../src/controllers/fichajeController');

const run = async (handler, req) => {
    const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    await handler({ params: {}, query: {}, body: {}, headers: {}, ...req }, res);
    return res;
};
const reset = () => { db.settings.clear(); db.users.length = 0; db.fichajes.length = 0; published.length = 0; };
const HERE = { latitude: 40.4168, longitude: -3.7038, accuracy: 10 };

test('sin configurar no se toma la ubicación nunca', () => {
    assert.deepStrictEqual(policy.resolve(null, { userId: 'u', department: 'IT' }), { office: false, remote: false });
});

test('un departamento con ubicación de oficina la toma en oficina (comportamiento anterior)', () => {
    assert.deepStrictEqual(policy.resolve(null, { userId: 'u', department: 'IT', hasGeofence: true }), { office: true, remote: false });
});

test('lo más concreto manda: persona > departamento > general', () => {
    const p = { defaults: { office: true, remote: false }, departments: { IT: { office: false, remote: true } }, users: { ana: { remote: false } } };
    assert.deepStrictEqual(policy.resolve(p, { userId: 'luis', department: 'IT' }), { office: false, remote: true });
    assert.deepStrictEqual(policy.resolve(p, { userId: 'ana', department: 'IT' }), { office: false, remote: false });
    assert.deepStrictEqual(policy.resolve(p, { userId: 'eva', department: 'Ventas' }), { office: true, remote: false });
});

test('normalize descarta valores que no son booleanos', () => {
    const n = policy.normalize({ defaults: { office: 'yes' }, departments: { IT: { office: 1 }, RRHH: { remote: true } }, users: { x: {} } });
    assert.deepStrictEqual(n, { defaults: { office: false, remote: false }, departments: { RRHH: { remote: true } }, users: {} });
});

test('fichar en oficina sin política activa: se descarta la ubicación aunque llegue', async () => {
    reset();
    db.users.push({ id: 'u1', department: 'IT' });
    const res = await run(ctrl.createFichaje, { user: { userId: 'u1' }, body: { tipo: 'ENTRADA', workMode: 'OFFICE', ...HERE } });
    assert.strictEqual(res.code, 200, JSON.stringify(res.body));
    assert.strictEqual(db.fichajes[0].latitude, null);
    assert.strictEqual(db.fichajes[0].longitude, null);
    assert.deepStrictEqual(res.body.status.location, { office: false, remote: false });
    assert.strictEqual(published[0][1], 'fichaje'); // el widget y otros dispositivos se enteran
});

test('fichar en teletrabajo con la ubicación activada para esa persona: se guarda', async () => {
    reset();
    db.users.push({ id: 'u2', department: 'IT' });
    db.settings.set('locationPolicy', JSON.stringify({ users: { u2: { remote: true } } }));
    const res = await run(ctrl.createFichaje, { user: { userId: 'u2' }, body: { tipo: 'ENTRADA', workMode: 'REMOTE', ...HERE } });
    assert.strictEqual(res.code, 200, JSON.stringify(res.body));
    assert.strictEqual(db.fichajes[0].latitude, HERE.latitude);
    assert.strictEqual(db.fichajes[0].workMode, 'REMOTE');
});

test('excepción por persona: sin ubicación aunque el departamento tenga geovalla obligatoria', async () => {
    reset();
    db.users.push({ id: 'u3', department: 'IT' });
    db.settings.set('officeLocation_IT', JSON.stringify({ latitude: 41, longitude: 2, maxDistance: 100, required: true }));
    db.settings.set('locationPolicy', JSON.stringify({ users: { u3: { office: false } } }));
    const res = await run(ctrl.createFichaje, { user: { userId: 'u3' }, body: { tipo: 'ENTRADA', workMode: 'OFFICE' } });
    assert.strictEqual(res.code, 200, JSON.stringify(res.body));
    assert.strictEqual(db.fichajes[0].latitude, null);
});

test('geovalla obligatoria sigue exigiendo ubicación a quien no tiene excepción', async () => {
    reset();
    db.users.push({ id: 'u4', department: 'IT' });
    db.settings.set('officeLocation_IT', JSON.stringify({ latitude: 41, longitude: 2, maxDistance: 100, required: true }));
    const res = await run(ctrl.createFichaje, { user: { userId: 'u4' }, body: { tipo: 'ENTRADA', workMode: 'OFFICE' } });
    assert.strictEqual(res.code, 400);
    assert.strictEqual(db.fichajes.length, 0);
});

test('GET /fichajes/current devuelve cuándo pedir la ubicación', async () => {
    reset();
    db.users.push({ id: 'u5', department: 'IT' });
    db.settings.set('locationPolicy', JSON.stringify({ departments: { IT: { office: true } } }));
    const res = await run(ctrl.getCurrentFichaje, { user: { userId: 'u5' } });
    assert.deepStrictEqual(res.body.location, { office: true, remote: false });
});
