const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret-test-secret-123';

// ── Prisma simulado: se inyecta en la caché de require antes de cargar los controladores ──
const db = { fichajes: [], adjustments: [], users: [], notifications: [] };
const matches = (row, where = {}) => Object.entries(where).every(([k, v]) => {
    if (v && typeof v === 'object' && !(v instanceof Date)) {
        if ('not' in v) return row[k] !== v.not;
        if ('gte' in v || 'lt' in v) return (v.gte === undefined || row[k] >= v.gte) && (v.lt === undefined || row[k] < v.lt);
        return true;
    }
    return row[k] === v;
});
const model = (key) => ({
    findUnique: async ({ where }) => db[key].find(r => r.id === where.id) || null,
    findFirst: async ({ where, orderBy } = {}) => {
        let rows = db[key].filter(r => matches(r, where));
        if (orderBy?.timestamp === 'desc') rows = rows.sort((a, b) => b.timestamp - a.timestamp);
        return rows[0] || null;
    },
    findMany: async ({ where } = {}) => db[key].filter(r => matches(r, where)),
    create: async ({ data }) => { const row = { id: `${key}-${db[key].length + 1}`, ...(key === 'adjustments' ? { status: 'PENDING' } : {}), ...data }; db[key].push(row); return row; },
    update: async ({ where, data }) => { const r = db[key].find(x => x.id === where.id); Object.assign(r, data); return r; },
    updateMany: async ({ where, data }) => { const rows = db[key].filter(r => matches(r, where)); rows.forEach(r => Object.assign(r, data)); return { count: rows.length }; },
    deleteMany: async () => ({ count: 0 }),
});
const withUser = (row) => (row ? { ...row, user: db.users.find(u => u.id === row.userId) } : row);
const prismaMock = {
    fichaje: { ...model('fichajes'), findUnique: async ({ where }) => withUser(db.fichajes.find(r => r.id === where.id) || null) },
    fichajeAdjustment: model('adjustments'),
    user: model('users'),
    lateArrivalNotification: {
        ...model('notifications'),
        create: async ({ data }) => { const row = withUser({ id: `n-${db.notifications.length + 1}`, ...data }); db.notifications.push(row); return row; },
    },
    $executeRaw: async () => 1,
    $executeRawUnsafe: async () => 1,
    $transaction: async (fn) => fn(prismaMock),
};
const mockModule = (rel, exports) => {
    const p = require.resolve(rel, { paths: [__dirname] });
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
mockModule('../src/lib/prisma', prismaMock);
const notified = [];
mockModule('../src/services/notificationService', {
    notifyUser: async (...a) => { notified.push(a); },
    notifyDepartmentManagers: async () => {}, notifyAllAdmins: async () => {},
});
mockModule('../src/controllers/notificationController', { createNotification: async () => ({}) });
mockModule('../src/services/emailService', { sendTemplateEmail: async () => { throw new Error('SMTP caído'); } });
mockModule('../src/services/auditService', {
    logAudit: async () => ({}),
    AUDIT_ACTIONS: new Proxy({}, { get: (_, k) => String(k) }),
});

const lateCtrl = require('../src/controllers/lateNotificationController');
const adjCtrl = require('../src/controllers/fichajeAdjustmentController');
const adminCtrl = require('../src/controllers/fichajeAdminController');

const run = async (handler, req) => {
    const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    await handler({ params: {}, query: {}, body: {}, headers: {}, ...req }, res);
    return res;
};
const reset = () => { for (const k of Object.keys(db)) db[k].length = 0; notified.length = 0; };
const D = (h, m = 0, d = 20) => new Date(2026, 9, d, h, m);   // 2026-10-20 (pasado respecto a "ahora" en los tests)

// Hasta ahora no se comprobaba el rol: cualquier empleado del departamento podía enviar avisos
test('aviso de llegada tarde: un empleado no puede enviarlo', async () => {
    reset();
    db.users.push({ id: 'emp', role: 'EMPLOYEE', department: 'IT', name: 'Emp' }, { id: 'victim', role: 'EMPLOYEE', department: 'IT', name: 'V', email: 'v@x.es', active: true });
    db.fichajes.push({ id: 'f1', userId: 'victim', tipo: 'ENTRADA', timestamp: D(10) });
    const res = await run(lateCtrl.createLateNotification, { user: { userId: 'emp', role: 'EMPLOYEE', department: 'IT' }, body: { userId: 'victim', fichajeId: 'f1' } });
    assert.strictEqual(res.code, 403);
    assert.strictEqual(db.notifications.length, 0);
});

test('aviso de llegada tarde: el destinatario es el dueño del fichaje y el fallo del correo no lo deshace', async () => {
    reset();
    db.users.push({ id: 'mgr', role: 'MANAGER', department: 'IT', name: 'Jefa' }, { id: 'a', role: 'EMPLOYEE', department: 'IT', name: 'Ana', email: 'a@x.es', active: true }, { id: 'b', role: 'EMPLOYEE', department: 'IT', name: 'Bea', email: 'b@x.es', active: true });
    db.fichajes.push({ id: 'f1', userId: 'a', tipo: 'ENTRADA', timestamp: D(10) });
    const user = { userId: 'mgr', role: 'MANAGER', department: 'IT' };

    // userId manipulado
    let res = await run(lateCtrl.createLateNotification, { user, body: { userId: 'b', fichajeId: 'f1' } });
    assert.strictEqual(res.code, 400);
    // Correcto aunque SMTP falle
    res = await run(lateCtrl.createLateNotification, { user, body: { fichajeId: 'f1' } });
    assert.strictEqual(res.code, 201);
    assert.strictEqual(db.notifications[0].userId, 'a');
    // Duplicado
    res = await run(lateCtrl.createLateNotification, { user, body: { fichajeId: 'f1' } });
    assert.strictEqual(res.code, 400);
});

test('aviso de llegada tarde: solo sobre entradas y solo de su departamento', async () => {
    reset();
    db.users.push({ id: 'mgr', role: 'MANAGER', department: 'IT', name: 'Jefa' }, { id: 'o', role: 'EMPLOYEE', department: 'RRHH', name: 'Otro', email: 'o@x.es', active: true });
    db.fichajes.push({ id: 'ent', userId: 'o', tipo: 'ENTRADA', timestamp: D(10) }, { id: 'sal', userId: 'o', tipo: 'SALIDA', timestamp: D(18) });
    const user = { userId: 'mgr', role: 'MANAGER', department: 'IT' };
    assert.strictEqual((await run(lateCtrl.createLateNotification, { user, body: { fichajeId: 'ent' } })).code, 403);
    db.users.find(u => u.id === 'o').department = 'IT';
    assert.strictEqual((await run(lateCtrl.createLateNotification, { user, body: { fichajeId: 'sal' } })).code, 400);
});

// ── Ajustes ──
const setupAdjustment = (extra = {}) => {
    reset();
    db.users.push({ id: 'emp', role: 'EMPLOYEE', department: 'IT', name: 'Emp' }, { id: 'mgr', role: 'MANAGER', department: 'IT', name: 'Jefa' });
    db.fichajes.push(
        { id: 'in', userId: 'emp', tipo: 'ENTRADA', timestamp: D(9), department: 'IT' },
        { id: 'out', userId: 'emp', tipo: 'SALIDA', timestamp: D(17), department: 'IT' },
    );
    db.adjustments.push({ id: 'adj', fichajeId: 'in', userId: 'emp', kind: 'EDIT', status: 'PENDING', requestedTimestamp: D(8, 30), originalTimestamp: D(9), reason: 'Olvidé fichar a tiempo', ...extra });
};
const adjRelations = () => {
    const a = db.adjustments.find(x => x.id === 'adj');
    prismaMock.fichajeAdjustment.findUnique = async ({ where }) => {
        const row = db.adjustments.find(r => r.id === where.id);
        return row ? { ...row, fichaje: db.fichajes.find(x => x.id === row.fichajeId), user: db.users.find(x => x.id === row.userId), manager: null } : null;
    };
    return a;
};

test('ajuste: no admite horas futuras, inválidas ni iguales a la actual', async () => {
    setupAdjustment();
    const user = { userId: 'emp', role: 'EMPLOYEE', department: 'IT' };
    const future = new Date(Date.now() + 3600 * 1000).toISOString();
    for (const [ts, expected] of [[future, 400], ['no-es-fecha', 400], [D(9).toISOString(), 400]]) {
        const res = await run(adjCtrl.create, { user, body: { fichajeId: 'in', requestedTimestamp: ts, reason: 'Motivo válido' } });
        assert.strictEqual(res.code, expected, String(ts));
    }
    db.adjustments.length = 0; // la solicitud pendiente de la preparación bloquearía una nueva sobre el mismo fichaje
    const ok = await run(adjCtrl.create, { user, body: { fichajeId: 'in', requestedTimestamp: D(8, 45).toISOString(), reason: 'Motivo válido' } });
    assert.strictEqual(ok.code, 201);
});

test('ajuste: aprobar que dejaría la salida antes de la entrada se rechaza y no cambia nada', async () => {
    setupAdjustment({ requestedTimestamp: D(18) }); // entrada a las 18:00 con la salida a las 17:00
    adjRelations();
    const res = await run(adjCtrl.approve, { params: { id: 'adj' }, user: { userId: 'mgr', role: 'MANAGER', department: 'IT' } });
    assert.strictEqual(res.code, 400);
    assert.strictEqual(db.fichajes.find(f => f.id === 'in').timestamp.getTime(), D(9).getTime());
});

test('ajuste: aprobar una corrección válida cambia la hora; una segunda aprobación recibe 409', async () => {
    setupAdjustment();
    adjRelations();
    const user = { userId: 'mgr', role: 'MANAGER', department: 'IT' };
    const first = await run(adjCtrl.approve, { params: { id: 'adj' }, user });
    assert.strictEqual(first.code, 200, JSON.stringify(first.body));
    assert.strictEqual(db.fichajes.find(f => f.id === 'in').timestamp.getTime(), D(8, 30).getTime());
    // Segunda petición con la solicitud ya cargada como pendiente (carrera): la reclamación atómica la frena
    prismaMock.fichajeAdjustment.findUnique = async () => ({ id: 'adj', status: 'PENDING', kind: 'EDIT', userId: 'emp', fichajeId: 'in', requestedTimestamp: D(8), reason: 'x', fichaje: db.fichajes[0], user: db.users[0] });
    const second = await run(adjCtrl.approve, { params: { id: 'adj' }, user });
    assert.strictEqual(second.code, 409);
});

test('ajuste: un responsable no aprueba el suyo ni el de otro departamento', async () => {
    setupAdjustment();
    adjRelations();
    db.users.push({ id: 'otro', role: 'MANAGER', department: 'RRHH', name: 'Otra' });
    assert.strictEqual((await run(adjCtrl.approve, { params: { id: 'adj' }, user: { userId: 'otro', role: 'MANAGER', department: 'RRHH' } })).code, 403);
    db.adjustments[0].userId = 'mgr';
    assert.strictEqual((await run(adjCtrl.approve, { params: { id: 'adj' }, user: { userId: 'mgr', role: 'MANAGER', department: 'IT' } })).code, 403);
});

test('ajuste: rechazar exige motivo y solo una vez', async () => {
    setupAdjustment();
    adjRelations();
    const user = { userId: 'mgr', role: 'MANAGER', department: 'IT' };
    assert.strictEqual((await run(adjCtrl.reject, { params: { id: 'adj' }, user, body: {} })).code, 400);
    const ok = await run(adjCtrl.reject, { params: { id: 'adj' }, user, body: { rejectionReason: 'No coincide con el cuadrante' } });
    assert.strictEqual(ok.code, 200);
    assert.strictEqual(ok.body.status, 'REJECTED');
    prismaMock.fichajeAdjustment.findUnique = async () => ({ id: 'adj', status: 'PENDING', userId: 'emp', requestedTimestamp: D(8), user: db.users[0] });
    assert.strictEqual((await run(adjCtrl.reject, { params: { id: 'adj' }, user, body: { rejectionReason: 'Otra vez' } })).code, 409);
});

// ── Secuencia del día con turnos de noche ──
test('validateDay: la salida de un turno de noche es válida si la entrada abierta es del día anterior', () => {
    const { validateDay } = adminCtrl.helpers;
    const prev = { tipo: 'ENTRADA', timestamp: D(22, 0, 19) };
    assert.doesNotThrow(() => validateDay([{ tipo: 'SALIDA', timestamp: D(6, 0, 20) }], prev));
    assert.throws(() => validateDay([{ tipo: 'SALIDA', timestamp: D(6, 0, 20) }], null), /Secuencia invalida/);
    // Entrada olvidada de hace días: ya no es una jornada en curso
    assert.throws(() => validateDay([{ tipo: 'SALIDA', timestamp: D(6, 0, 20) }], { tipo: 'ENTRADA', timestamp: D(8, 0, 10) }), /Secuencia invalida/);
    // Un día normal sigue exigiendo ENTRADA primero, sin solapes
    assert.throws(() => validateDay([{ tipo: 'SALIDA', timestamp: D(8) }, { tipo: 'ENTRADA', timestamp: D(9) }], { tipo: 'SALIDA', timestamp: D(7, 0, 19) }), /Secuencia invalida/);
    assert.throws(() => validateDay([{ tipo: 'ENTRADA', timestamp: D(8) }, { tipo: 'SALIDA', timestamp: D(8) }]), /solapan/);
});

test('fichaje manual: crear la salida de un turno de noche en el día siguiente', async () => {
    reset();
    db.users.push({ id: 'emp', role: 'EMPLOYEE', department: 'IT', name: 'Emp' }, { id: 'adm', role: 'ADMIN', department: 'IT', name: 'Admin' });
    db.fichajes.push({ id: 'noche', userId: 'emp', tipo: 'ENTRADA', timestamp: D(22, 0, 19), department: 'IT' });
    const res = await run(adminCtrl.createManual, {
        user: { userId: 'adm', role: 'ADMIN', department: 'IT' },
        body: { userId: 'emp', tipo: 'SALIDA', timestamp: D(6, 0, 20).toISOString(), reason: 'Olvidó fichar' }
    });
    assert.strictEqual(res.code, 201, JSON.stringify(res.body));
});

test('día olvidado: se pide, se valida y al aprobar crea entrada y salida', async () => {
    reset();
    db.users.push({ id: 'emp', role: 'EMPLOYEE', department: 'IT', name: 'Emp' }, { id: 'mgr', role: 'MANAGER', department: 'IT', name: 'Jefa' });
    const user = { userId: 'emp', role: 'EMPLOYEE', department: 'IT' };
    const day = (h, m = 0, back = 1) => { const d = new Date(); d.setDate(d.getDate() - back); d.setHours(h, m, 0, 0); return d.toISOString(); };
    const body = (over = {}) => ({ kind: 'ADD_DAY', requestedTimestamp: day(9), requestedExitTimestamp: day(17), reason: 'Olvidé fichar todo el día', ...over });

    for (const [over, label] of [
        [{ requestedExitTimestamp: day(8) }, 'salida antes de la entrada'],
        [{ requestedExitTimestamp: undefined }, 'sin salida'],
        [{ requestedTimestamp: day(9, 0, 0), requestedExitTimestamp: new Date(Date.now() + 7200e3).toISOString() }, 'futuro'],
        [{ requestedTimestamp: day(9, 0, 90), requestedExitTimestamp: day(17, 0, 90) }, 'demasiado antiguo'],
        [{ requestedExitTimestamp: day(17, 0, 0) }, 'cruza de día'],
        [{ reason: 'no' }, 'motivo corto'],
    ]) assert.strictEqual((await run(adjCtrl.create, { user, body: body(over) })).code, 400, label);

    const created = await run(adjCtrl.create, { user, body: body() });
    assert.strictEqual(created.code, 201, JSON.stringify(created.body));
    assert.strictEqual(db.adjustments[0].kind, 'ADD_DAY');
    assert.strictEqual((await run(adjCtrl.create, { user, body: body() })).code, 400, 'duplicada');

    prismaMock.fichajeAdjustment.findUnique = async ({ where }) => {
        const row = db.adjustments.find(r => r.id === where.id);
        return row ? { ...row, fichaje: null, user: db.users.find(x => x.id === row.userId), manager: null } : null;
    };
    const id = db.adjustments[0].id;
    const approved = await run(adjCtrl.approve, { params: { id }, user: { userId: 'mgr', role: 'MANAGER', department: 'IT' } });
    assert.strictEqual(approved.code, 200, JSON.stringify(approved.body));
    assert.deepStrictEqual(db.fichajes.map(f => [f.tipo, f.source]), [['ENTRADA', 'MANUAL'], ['SALIDA', 'MANUAL']]);
    assert.strictEqual(db.fichajes[1].timestamp.toISOString(), day(17));

    // El día ya tiene fichajes: ya no se puede pedir otro igual
    assert.strictEqual((await run(adjCtrl.create, { user, body: body() })).code, 400);
});
