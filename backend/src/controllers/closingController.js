const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { groupFichajesByDay, localDateKey } = require('../utils/fichajeUtils');
const { logAudit } = require('../services/auditService');

/**
 * Cierre mensual del registro de jornada con acuse del trabajador.
 * Buena práctica de fiabilidad del registro (ET art. 34.9): cada mes la persona confirma que sus
 * fichajes son correctos. Se guarda el hash del registro; si luego se corrige, el acuse queda
 * "desactualizado" y hay que volver a confirmar.
 */

function parsePeriod(q) {
    const year = parseInt(q.year, 10);
    const month = parseInt(q.month, 10);
    if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) return null;
    return { year, month, start: new Date(year, month - 1, 1), end: new Date(year, month, 1) };
}

/** Huella del registro del mes: id, tipo e instante de cada fichaje, en orden. */
function recordsHash(fichajes) {
    const canon = [...fichajes]
        .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp) || String(a.id).localeCompare(String(b.id)))
        .map(f => `${f.id}|${f.tipo}|${new Date(f.timestamp).toISOString()}`)
        .join('\n');
    return crypto.createHash('sha256').update(canon).digest('hex');
}

const monthEnded = (period, now = new Date()) => now >= period.end;

function summarize(fichajes, period) {
    const days = groupFichajesByDay(fichajes, [], null).filter(d => d.date >= localDateKey(period.start) && d.date < localDateKey(period.end));
    const totalHours = Math.round(days.reduce((s, d) => s + d.horasTrabajadas, 0) * 100) / 100;
    return { records: fichajes.length, totalHours, daysWorked: days.length, hash: recordsHash(fichajes) };
}

const statusOf = (summary, ack) => {
    if (summary.records === 0) return 'NO_RECORDS';
    if (!ack) return 'PENDING';
    return ack.recordsHash === summary.hash ? 'CONFIRMED' : 'CHANGED';
};

const loadMonth = (userIdOrIds, period) => prisma.fichaje.findMany({
    where: { userId: Array.isArray(userIdOrIds) ? { in: userIdOrIds } : userIdOrIds, timestamp: { gte: period.start, lt: period.end } },
    orderBy: { timestamp: 'asc' },
    select: { id: true, userId: true, tipo: true, timestamp: true },
});

/** GET /api/fichajes/closing?year=&month= — estado de mi cierre de ese mes */
exports.getMine = async (req, res) => {
    try {
        const period = parsePeriod(req.query);
        if (!period) return res.status(400).json({ error: 'year y month obligatorios' });
        const userId = req.user.userId;
        const [fichajes, ack] = await Promise.all([
            loadMonth(userId, period),
            prisma.monthlyAck.findUnique({ where: { userId_year_month: { userId, year: period.year, month: period.month } } }),
        ]);
        const s = summarize(fichajes, period);
        res.json({
            year: period.year, month: period.month, canConfirm: monthEnded(period) && s.records > 0,
            status: statusOf(s, ack), records: s.records, daysWorked: s.daysWorked, totalHours: s.totalHours,
            acknowledgedAt: ack ? ack.acknowledgedAt : null,
        });
    } catch (error) {
        console.error('Closing status error:', error);
        res.status(500).json({ error: 'No se pudo consultar el cierre del mes' });
    }
};

/** POST /api/fichajes/closing { year, month } — confirmo que mi registro del mes es correcto */
exports.acknowledge = async (req, res) => {
    try {
        const period = parsePeriod(req.body || {});
        if (!period) return res.status(400).json({ error: 'year y month obligatorios' });
        if (!monthEnded(period)) return res.status(400).json({ error: 'El mes todavía no ha terminado', code: 'MONTH_NOT_ENDED' });
        const userId = req.user.userId;
        const fichajes = await loadMonth(userId, period);
        const s = summarize(fichajes, period);
        if (s.records === 0) return res.status(400).json({ error: 'No hay fichajes ese mes', code: 'NO_RECORDS' });

        const data = { recordsHash: s.hash, records: s.records, totalHours: s.totalHours, acknowledgedAt: new Date() };
        const ack = await prisma.monthlyAck.upsert({
            where: { userId_year_month: { userId, year: period.year, month: period.month } },
            update: data,
            create: { userId, year: period.year, month: period.month, ...data },
        });
        await logAudit(userId, 'MONTH_ACK', 'FICHAJE', `${period.year}-${String(period.month).padStart(2, '0')}`, { records: s.records, totalHours: s.totalHours, hash: s.hash }, req);
        res.json({ year: period.year, month: period.month, status: 'CONFIRMED', records: s.records, totalHours: s.totalHours, acknowledgedAt: ack.acknowledgedAt });
    } catch (error) {
        console.error('Closing acknowledge error:', error);
        res.status(500).json({ error: 'No se pudo confirmar el mes' });
    }
};

/** GET /api/fichajes/closing/team?year=&month=&department= — quién ha confirmado (responsable: su departamento) */
exports.getTeam = async (req, res) => {
    try {
        const period = parsePeriod(req.query);
        if (!period) return res.status(400).json({ error: 'year y month obligatorios' });
        const role = req.user.role;
        let department = typeof req.query.department === 'string' && req.query.department ? req.query.department : null;
        if (role === 'MANAGER') {
            if (department && department !== req.user.department) return res.status(403).json({ error: 'No autorizado para este departamento', code: 'DEPARTMENT_FORBIDDEN' });
            department = req.user.department;
        } else if (role !== 'ADMIN') {
            return res.status(403).json({ error: 'No autorizado' });
        }
        if (!department) return res.status(400).json({ error: 'department es obligatorio' });

        const users = await prisma.user.findMany({ where: { department, role: { not: 'ADMIN' }, active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
        const ids = users.map(u => u.id);
        const [fichajes, acks] = await Promise.all([
            ids.length ? loadMonth(ids, period) : [],
            ids.length ? prisma.monthlyAck.findMany({ where: { userId: { in: ids }, year: period.year, month: period.month } }) : [],
        ]);
        const members = users.map(u => {
            const s = summarize(fichajes.filter(f => f.userId === u.id), period);
            return { userId: u.id, name: u.name, status: statusOf(s, acks.find(a => a.userId === u.id)), totalHours: s.totalHours };
        });
        const count = (st) => members.filter(m => m.status === st).length;
        res.json({
            year: period.year, month: period.month, department, monthEnded: monthEnded(period), members,
            confirmed: count('CONFIRMED'), pending: count('PENDING') + count('CHANGED'),
        });
    } catch (error) {
        console.error('Closing team error:', error);
        res.status(500).json({ error: 'No se pudo consultar el cierre del equipo' });
    }
};
