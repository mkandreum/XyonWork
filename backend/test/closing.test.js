const test = require('node:test');
const assert = require('node:assert');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret-test-secret-123';

const db = { fichajes: [], acks: [], users: [] };
const prismaMock = {
    fichaje: { findMany: async () => db.fichajes },
    monthlyAck: {
        findUnique: async () => db.acks[0] || null,
        findMany: async () => db.acks,
        upsert: async ({ create, update }) => (db.acks[0] ? Object.assign(db.acks[0], update) : (db.acks[0] = { ...create })),
    },
    user: { findMany: async () => db.users },
};
const mock = (rel, exports) => { const p = require.resolve(rel, { paths: [__dirname] }); require.cache[p] = { id: p, filename: p, loaded: true, exports }; };
mock('../src/lib/prisma', prismaMock);
mock('../src/services/auditService', { logAudit: async () => ({}) });
const ctrl = require('../src/controllers/closingController');

const run = async (handler, req) => {
    const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    await handler({ query: {}, body: {}, ...req }, res);
    return res;
};
const punch = (id, tipo, d, h) => ({ id, userId: 'u', tipo, timestamp: new Date(2026, 8, d, h) });
const user = { userId: 'u', role: 'EMPLOYEE', department: 'IT' };

test('cierre: no se puede confirmar un mes sin terminar ni sin fichajes', async () => {
    db.fichajes = []; db.acks = [];
    const future = await run(ctrl.acknowledge, { user, body: { year: 2099, month: 1 } });
    assert.strictEqual(future.code, 400);
    assert.strictEqual(future.body.code, 'MONTH_NOT_ENDED');
    const empty = await run(ctrl.acknowledge, { user, body: { year: 2026, month: 9 } });
    assert.strictEqual(empty.body.code, 'NO_RECORDS');
    assert.strictEqual((await run(ctrl.getMine, { user, query: { year: 'x', month: 3 } })).code, 400);
});

test('cierre: confirmar, y quedar desactualizado si el registro cambia después', async () => {
    db.acks = [];
    db.fichajes = [punch('a', 'ENTRADA', 1, 9), punch('b', 'SALIDA', 1, 17)];
    let st = await run(ctrl.getMine, { user, query: { year: 2026, month: 9 } });
    assert.strictEqual(st.body.status, 'PENDING');
    assert.strictEqual(st.body.canConfirm, true);
    assert.strictEqual(st.body.totalHours, 8);

    const ok = await run(ctrl.acknowledge, { user, body: { year: 2026, month: 9 } });
    assert.strictEqual(ok.body.status, 'CONFIRMED');
    st = await run(ctrl.getMine, { user, query: { year: 2026, month: 9 } });
    assert.strictEqual(st.body.status, 'CONFIRMED');

    // un responsable corrige la salida a las 18:00: el acuse ya no vale
    db.fichajes = [punch('a', 'ENTRADA', 1, 9), punch('b', 'SALIDA', 1, 18)];
    st = await run(ctrl.getMine, { user, query: { year: 2026, month: 9 } });
    assert.strictEqual(st.body.status, 'CHANGED');
});

test('cierre de equipo: solo su departamento y solo responsables', async () => {
    db.users = [{ id: 'u', name: 'Ana' }];
    db.fichajes = [punch('a', 'ENTRADA', 1, 9), punch('b', 'SALIDA', 1, 17)];
    db.acks = [];
    const mgr = { userId: 'm', role: 'MANAGER', department: 'IT' };
    assert.strictEqual((await run(ctrl.getTeam, { user: mgr, query: { year: 2026, month: 9, department: 'RRHH' } })).code, 403);
    const r = await run(ctrl.getTeam, { user: mgr, query: { year: 2026, month: 9 } });
    assert.strictEqual(r.body.pending, 1);
    assert.strictEqual(r.body.members[0].status, 'PENDING');
    assert.strictEqual((await run(ctrl.getTeam, { user, query: { year: 2026, month: 9 } })).code, 403);
});
