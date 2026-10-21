const { traceContext } = require('../services/fichajeTrace');
const prisma = require('../lib/prisma');
const { getLocalMidnight } = require('../utils/fichajeUtils');
const { logAudit, AUDIT_ACTIONS } = require('../services/auditService');
const { notifyUser } = require('../services/notificationService');
const { helpers: dayHelpers } = require('./fichajeAdminController');
const { HttpError } = dayHelpers;
const { notifyDepartmentManagers, notifyAllAdmins } = require('../services/notificationService');

const dateLabel = (d) => new Date(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: process.env.REPORT_TIMEZONE || 'Europe/Madrid' });

const REMINDER_COOLDOWN_MS = 12 * 60 * 60 * 1000;

/**
 * POST /api/fichaje-adjustments/:id/remind
 * El empleado recuerda a su responsable una solicitud pendiente (como mucho cada 12 h).
 */
exports.remind = async (req, res) => {
    try {
        const userId = req.user.userId;
        const adjustment = await prisma.fichajeAdjustment.findUnique({
            where: { id: req.params.id },
            include: { user: { select: { id: true, name: true, department: true } } }
        });
        // Solo las propias; sin revelar si existe una ajena
        if (!adjustment || adjustment.userId !== userId) {
            return res.status(404).json({ error: 'Solicitud no encontrada' });
        }
        if (adjustment.status !== 'PENDING') {
            return res.status(400).json({ error: 'Esta solicitud ya está resuelta', code: 'NOT_PENDING' });
        }
        const last = adjustment.lastReminderAt ? adjustment.lastReminderAt.getTime() : 0;
        const wait = last + REMINDER_COOLDOWN_MS - Date.now();
        if (wait > 0) {
            return res.status(429).json({
                error: `Ya avisaste hace poco. Podrás volver a recordarlo en ${Math.ceil(wait / 3600000)} h.`,
                code: 'REMINDER_TOO_SOON'
            });
        }

        const hours = Math.max(1, Math.round((Date.now() - adjustment.createdAt.getTime()) / 3600000));
        const data = {
            employeeName: adjustment.user.name,
            date: dateLabel(adjustment.originalTimestamp),
            waitingLabel: hours >= 48 ? `${Math.round(hours / 24)} días` : `${hours} h`
        };
        await Promise.all([
            notifyDepartmentManagers(adjustment.user.department, 'FICHAJE_ADJUSTMENT_REMINDER', data),
            notifyAllAdmins('FICHAJE_ADJUSTMENT_REMINDER', data)
        ]);
        const updated = await prisma.fichajeAdjustment.update({
            where: { id: adjustment.id },
            data: { lastReminderAt: new Date() }
        });
        res.json({ ok: true, lastReminderAt: updated.lastReminderAt });
    } catch (error) {
        console.error('Error reminding adjustment:', error);
        res.status(500).json({ error: 'No se pudo enviar el recordatorio' });
    }
};

const MAX_DAY_BACK_DAYS = 60;

/** Solicitud de un día entero olvidado: entrada y salida el mismo día, sin fichajes ese día. */
async function createAddDay(req, res, reason) {
    const userId = req.user.userId;
    if (!req.body?.requestedTimestamp || !req.body?.requestedExitTimestamp) {
        return res.status(400).json({ error: 'Indica la hora de entrada y la de salida' });
    }
    const entry = new Date(req.body.requestedTimestamp);
    const exit = new Date(req.body.requestedExitTimestamp);
    if (reason.length < 5 || reason.length > 500) {
        return res.status(400).json({ error: 'El motivo debe tener entre 5 y 500 caracteres' });
    }
    if (isNaN(entry.getTime()) || isNaN(exit.getTime()) || entry.getFullYear() < 2000) {
        return res.status(400).json({ error: 'Hora solicitada no válida' });
    }
    if (exit.getTime() <= entry.getTime()) return res.status(400).json({ error: 'La salida tiene que ser posterior a la entrada' });
    if (exit.getTime() > Date.now() + 60 * 1000) return res.status(400).json({ error: 'No se pueden solicitar fichajes en el futuro' });
    if (getLocalMidnight(entry).getTime() !== getLocalMidnight(exit).getTime()) {
        return res.status(400).json({ error: 'Entrada y salida deben ser el mismo día. Si el turno cruzó la medianoche, pídeselo a administración.' });
    }
    const oldest = new Date();
    oldest.setDate(oldest.getDate() - MAX_DAY_BACK_DAYS);
    if (entry.getTime() < getLocalMidnight(oldest).getTime()) {
        return res.status(400).json({ error: `Solo se pueden pedir días de los últimos ${MAX_DAY_BACK_DAYS} días. Para fechas anteriores, habla con administración.` });
    }

    const { start, end } = dayHelpers.dayRange(entry);
    const existing = await prisma.fichaje.findFirst({ where: { userId, timestamp: { gte: start, lt: end } }, select: { id: true } });
    if (existing) return res.status(400).json({ error: 'Ese día ya tiene fichajes. Corrige el que existe en lugar de añadir el día.' });
    const duplicate = await prisma.fichajeAdjustment.findFirst({
        where: { userId, kind: 'ADD_DAY', status: 'PENDING', requestedTimestamp: { gte: start, lt: end } }, select: { id: true }
    });
    if (duplicate) return res.status(400).json({ error: 'Ya hay una solicitud pendiente para ese día' });

    const adjustment = await prisma.fichajeAdjustment.create({
        data: { userId, kind: 'ADD_DAY', originalTimestamp: entry, requestedTimestamp: entry, requestedExitTimestamp: exit, reason },
        include: { user: { select: { id: true, name: true, email: true, department: true } } }
    });
    try {
        const data = { kind: 'ADD_DAY', employeeName: adjustment.user.name, date: dateLabel(entry), reason: reason.slice(0, 140) };
        await Promise.all([
            notifyDepartmentManagers(adjustment.user.department, 'FICHAJE_ADJUSTMENT_PENDING', data),
            notifyAllAdmins('FICHAJE_ADJUSTMENT_PENDING', data)
        ]);
    } catch (e) {
        console.error('Could not notify reviewers of the adjustment:', e.message);
    }
    return res.status(201).json(adjustment);
}

/**
 * POST /api/fichaje-adjustments
 * Crear solicitud de ajuste de fichaje (empleado)
 */
exports.create = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { fichajeId, requestedTimestamp } = req.body || {};
        const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
        const kind = req.body?.kind === 'ADD_EXIT' ? 'ADD_EXIT' : req.body?.kind === 'ADD_DAY' ? 'ADD_DAY' : 'EDIT';
        if (kind === 'ADD_DAY') return await createAddDay(req, res, reason);

        if (typeof fichajeId !== 'string' || !fichajeId || !requestedTimestamp || !reason) {
            return res.status(400).json({
                error: 'Se requieren fichajeId, requestedTimestamp y reason'
            });
        }

        if (reason.length < 5 || reason.length > 500) {
            return res.status(400).json({
                error: 'El motivo debe tener entre 5 y 500 caracteres'
            });
        }

        // La hora pedida tiene que ser un instante válido y no estar en el futuro
        const requested = new Date(requestedTimestamp);
        if (isNaN(requested.getTime()) || requested.getFullYear() < 2000) {
            return res.status(400).json({ error: 'Hora solicitada no válida' });
        }
        if (requested.getTime() > Date.now() + 60 * 1000) {
            return res.status(400).json({ error: 'No se pueden solicitar fichajes en el futuro' });
        }

        // Verify the fichaje exists and belongs to the user
        const fichaje = await prisma.fichaje.findUnique({
            where: { id: fichajeId },
            include: { user: { select: { id: true, department: true } } }
        });

        if (!fichaje) {
            return res.status(404).json({ error: 'Fichaje no encontrado' });
        }

        if (fichaje.userId !== userId) {
            return res.status(403).json({ error: 'No puedes ajustar fichajes de otro usuario' });
        }

        if (kind === 'EDIT' && requested.getTime() === fichaje.timestamp.getTime()) {
            return res.status(400).json({ error: 'La hora solicitada es la misma que la actual' });
        }

        if (kind === 'ADD_EXIT') {
            // Salida olvidada: debe ser una entrada abierta (la última del empleado), la hora pedida va después de
            // la entrada, el mismo día y no en el futuro.
            if (fichaje.tipo !== 'ENTRADA') return res.status(400).json({ error: 'Solo se puede añadir la salida de una entrada' });
            const later = await prisma.fichaje.findFirst({ where: { userId, timestamp: { gt: fichaje.timestamp } }, select: { id: true } });
            if (later) return res.status(400).json({ error: 'Esa entrada ya tiene una salida registrada' });
            if (requested.getTime() <= fichaje.timestamp.getTime()) return res.status(400).json({ error: 'La salida tiene que ser posterior a la entrada' });
            if (requested.getTime() > Date.now() + 60 * 1000) return res.status(400).json({ error: 'No se pueden pedir salidas en el futuro' });
            if (getLocalMidnight(requested).getTime() !== getLocalMidnight(fichaje.timestamp).getTime()) {
                return res.status(400).json({ error: 'La salida debe ser el mismo día que la entrada. Si el turno cruzó la medianoche, pídeselo a administración.' });
            }
        }

        // Check if there's already a pending adjustment for this fichaje
        const existingAdjustment = await prisma.fichajeAdjustment.findFirst({
            where: {
                fichajeId,
                status: 'PENDING'
            }
        });

        if (existingAdjustment) {
            return res.status(400).json({
                error: 'Ya existe una solicitud de ajuste pendiente para este fichaje'
            });
        }

        // Create the adjustment request
        const adjustment = await prisma.fichajeAdjustment.create({
            data: {
                fichajeId,
                userId,
                originalTimestamp: fichaje.timestamp,
                requestedTimestamp: requested,
                reason,
                kind
            },
            include: {
                fichaje: true,
                user: { select: { id: true, name: true, email: true, department: true } }
            }
        });

        // Avisar a quien tiene que revisarlo: responsables del departamento y administradores
        try {
            const data = {
                kind,
                employeeName: adjustment.user.name,
                date: fichaje.timestamp.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: process.env.REPORT_TIMEZONE || 'Europe/Madrid' }),
                reason: reason.slice(0, 140)
            };
            await Promise.all([
                notifyDepartmentManagers(fichaje.user.department, 'FICHAJE_ADJUSTMENT_PENDING', data),
                notifyAllAdmins('FICHAJE_ADJUSTMENT_PENDING', data)
            ]);
        } catch (e) {
            console.error('Could not notify reviewers of the adjustment:', e.message);
        }

        res.status(201).json(adjustment);
    } catch (error) {
        console.error('Error creating fichaje adjustment:', error);
        res.status(500).json({ error: 'Error al crear solicitud de ajuste' });
    }
};

/**
 * GET /api/fichaje-adjustments
 * Obtener mis solicitudes de ajuste (empleado)
 */
exports.getMyRequests = async (req, res) => {
    try {
        const userId = req.user.userId;

        const adjustments = await prisma.fichajeAdjustment.findMany({
            where: { userId },
            include: {
                fichaje: true,
                manager: { select: { id: true, name: true } }
            },
            orderBy: { createdAt: 'desc' }
        });

        res.json(adjustments);
    } catch (error) {
        console.error('Error getting my adjustments:', error);
        res.status(500).json({ error: 'Error al obtener solicitudes' });
    }
};

/**
 * GET /api/fichaje-adjustments/pending
 * Obtener solicitudes pendientes de mi equipo (manager/admin)
 */
exports.getPending = async (req, res) => {
    try {
        const userId = req.user.userId;
        const userRole = req.user.role;

        // Get the requesting user's department
        const requestingUser = await prisma.user.findUnique({
            where: { id: userId },
            select: { department: true }
        });

        let where = { status: 'PENDING' };

        // Managers can only see their department's requests
        if (userRole === 'MANAGER') {
            where.user = { department: requestingUser.department };
        }
        // Admins can see all departments

        const adjustments = await prisma.fichajeAdjustment.findMany({
            where,
            include: {
                fichaje: true,
                user: { select: { id: true, name: true, email: true, department: true } }
            },
            orderBy: { createdAt: 'asc' } // FIFO
        });

        res.json(adjustments);
    } catch (error) {
        console.error('Error getting pending adjustments:', error);
        res.status(500).json({ error: 'Error al obtener solicitudes pendientes' });
    }
};

/**
 * GET /api/fichaje-adjustments/all
 * Obtener todas las solicitudes (manager/admin) con historial
 */
exports.getAll = async (req, res) => {
    try {
        const userId = req.user.userId;
        const userRole = req.user.role;

        const requestingUser = await prisma.user.findUnique({
            where: { id: userId },
            select: { department: true }
        });

        let where = {};

        if (userRole === 'MANAGER') {
            where.user = { department: requestingUser.department };
        }

        const adjustments = await prisma.fichajeAdjustment.findMany({
            where,
            include: {
                fichaje: true,
                user: { select: { id: true, name: true, email: true, department: true } },
                manager: { select: { id: true, name: true } }
            },
            orderBy: { createdAt: 'desc' },
            take: 50
        });

        res.json(adjustments);
    } catch (error) {
        console.error('Error getting all adjustments:', error);
        res.status(500).json({ error: 'Error al obtener solicitudes' });
    }
};

/**
 * PATCH /api/fichaje-adjustments/:id/approve
 * Aprobar solicitud (manager/admin) — actualiza el timestamp del fichaje
 */
exports.approve = async (req, res) => {
    try {
        const { id } = req.params;
        const managerId = req.user.userId;
        const managerRole = req.user.role;

        const adjustment = await prisma.fichajeAdjustment.findUnique({
            where: { id },
            include: {
                fichaje: true,
                user: { select: { id: true, name: true, department: true } }
            }
        });

        if (!adjustment) {
            return res.status(404).json({ error: 'Solicitud no encontrada' });
        }

        if (adjustment.status !== 'PENDING') {
            return res.status(400).json({ error: 'Esta solicitud ya fue procesada' });
        }

        // Managers can only approve within their department
        if (managerRole === 'MANAGER' && req.user.department !== adjustment.user.department) {
            return res.status(403).json({ error: 'No puedes aprobar solicitudes de otro departamento' });
        }

        // Nadie aprueba sus propias correcciones (un responsable lo pide a administración)
        if (adjustment.userId === managerId && managerRole !== 'ADMIN') {
            return res.status(403).json({ error: 'No puedes aprobar tus propias solicitudes; pídeselo a un administrador' });
        }

        // Una transacción: reclamar la solicitud (solo una aprobación gana si llegan dos a la vez),
        // validar que el día queda coherente y aplicar el cambio
        await prisma.$transaction(async (tx) => {
            await dayHelpers.lockUser(tx, adjustment.userId);
            const claimed = await tx.fichajeAdjustment.updateMany({
                where: { id, status: 'PENDING' },
                data: { status: 'APPROVED', managerId, resolvedAt: new Date() }
            });
            if (claimed.count === 0) throw new HttpError(409, 'Esta solicitud ya fue procesada');

            // Trazado: quién aprueba y el motivo del empleado
            await traceContext(tx, managerId, `Ajuste aprobado: ${adjustment.reason || ''}`);
            if (adjustment.kind === 'ADD_DAY') {
                // Día olvidado: se crean ENTRADA y SALIDA (origen MANUAL) si el día sigue vacío y coherente
                const entry = { tipo: 'ENTRADA', timestamp: adjustment.requestedTimestamp };
                const exit = { tipo: 'SALIDA', timestamp: adjustment.requestedExitTimestamp };
                const { rows, prev } = await dayHelpers.loadDay(tx, adjustment.userId, entry.timestamp);
                dayHelpers.validateDay([...rows, entry, exit], prev);
                const dept = adjustment.user.department;
                const first = await tx.fichaje.create({ data: { source: 'MANUAL', userId: adjustment.userId, ...entry, department: dept } });
                await tx.fichaje.create({ data: { source: 'MANUAL', userId: adjustment.userId, ...exit, department: dept } });
                adjustment.createdFichajeId = first.id;
            } else if (adjustment.kind === 'ADD_EXIT') {
                // Salida olvidada: se crea el fichaje SALIDA (origen MANUAL) si el día sigue siendo válido
                const { rows, prev } = await dayHelpers.loadDay(tx, adjustment.userId, adjustment.requestedTimestamp);
                dayHelpers.validateDay([...rows, { tipo: 'SALIDA', timestamp: adjustment.requestedTimestamp }], prev);
                const created = await tx.fichaje.create({
                    data: { source: 'MANUAL', userId: adjustment.userId, tipo: 'SALIDA', timestamp: adjustment.requestedTimestamp, department: adjustment.user.department }
                });
                adjustment.createdFichajeId = created.id;
            } else {
                const fichaje = adjustment.fichaje;
                // El día de destino (y el de origen, si cambia de día) tiene que seguir alternando ENTRADA/SALIDA
                const target = await dayHelpers.loadDay(tx, adjustment.userId, adjustment.requestedTimestamp, fichaje.id);
                dayHelpers.validateDay([...target.rows, { tipo: fichaje.tipo, timestamp: adjustment.requestedTimestamp }], target.prev);
                if (dayHelpers.dayRange(adjustment.requestedTimestamp).start.getTime() !== dayHelpers.dayRange(fichaje.timestamp).start.getTime()) {
                    const origin = await dayHelpers.loadDay(tx, adjustment.userId, fichaje.timestamp, fichaje.id);
                    dayHelpers.validateDay(origin.rows, origin.prev);
                }
                await tx.fichaje.update({
                    where: { id: adjustment.fichajeId },
                    data: { timestamp: adjustment.requestedTimestamp }
                });
            }
        });

        await logAudit(managerId, adjustment.kind !== 'EDIT' ? AUDIT_ACTIONS.FICHAJE_MANUAL_CREATED : AUDIT_ACTIONS.FICHAJE_ADJUSTMENT_APPROVED, 'FICHAJE',
            adjustment.createdFichajeId || adjustment.fichajeId, { adjustmentId: id, kind: adjustment.kind, targetUserId: adjustment.userId }, req);
        notifyUser(adjustment.userId, 'FICHAJE_ADJUSTMENT_APPROVED', { date: dateLabel(adjustment.requestedTimestamp) }).catch(() => { /* no crítico */ });

        // Return with full data
        const updated = await prisma.fichajeAdjustment.findUnique({
            where: { id },
            include: {
                fichaje: true,
                user: { select: { id: true, name: true, email: true, department: true } },
                manager: { select: { id: true, name: true } }
            }
        });

        res.json(updated);
    } catch (error) {
        if (error && error.status && error.status < 500) {
            // Día que ya no cuadra (p. ej. se registró otra salida mientras tanto)
            return res.status(error.status).json({ error: error.message });
        }
        if (error && error.code === 'P2025') {
            return res.status(404).json({ error: 'El fichaje de esta solicitud ya no existe' });
        }
        console.error('Error approving adjustment:', error);
        res.status(500).json({ error: 'Error al aprobar solicitud' });
    }
};

/**
 * PATCH /api/fichaje-adjustments/:id/reject
 * Rechazar solicitud (manager/admin)
 */
exports.reject = async (req, res) => {
    try {
        const { id } = req.params;
        const managerId = req.user.userId;
        const managerRole = req.user.role;
        const rejectionReason = typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim() : '';
        if (rejectionReason.length < 3 || rejectionReason.length > 300) {
            return res.status(400).json({ error: 'Indica el motivo del rechazo (3-300 caracteres)' });
        }

        const adjustment = await prisma.fichajeAdjustment.findUnique({
            where: { id },
            include: {
                user: { select: { id: true, name: true, department: true } }
            }
        });

        if (!adjustment) {
            return res.status(404).json({ error: 'Solicitud no encontrada' });
        }

        if (adjustment.status !== 'PENDING') {
            return res.status(400).json({ error: 'Esta solicitud ya fue procesada' });
        }

        // Managers can only reject within their department
        if (managerRole === 'MANAGER' && req.user.department !== adjustment.user.department) {
            return res.status(403).json({ error: 'No puedes rechazar solicitudes de otro departamento' });
        }

        const claimed = await prisma.fichajeAdjustment.updateMany({
            where: { id, status: 'PENDING' },
            data: { status: 'REJECTED', managerId, rejectionReason, resolvedAt: new Date() }
        });
        if (claimed.count === 0) {
            return res.status(409).json({ error: 'Esta solicitud ya fue procesada' });
        }
        await logAudit(managerId, AUDIT_ACTIONS.FICHAJE_ADJUSTMENT_REJECTED, 'FICHAJE', adjustment.fichajeId || adjustment.id,
            { adjustmentId: id, kind: adjustment.kind, targetUserId: adjustment.userId, reason: rejectionReason }, req);

        const rejected = await prisma.fichajeAdjustment.findUnique({
            where: { id },
            include: {
                fichaje: true,
                user: { select: { id: true, name: true, email: true, department: true } },
                manager: { select: { id: true, name: true } }
            }
        });

        notifyUser(adjustment.userId, 'FICHAJE_ADJUSTMENT_REJECTED', { date: dateLabel(adjustment.requestedTimestamp), reason: rejectionReason }).catch(() => { /* no crítico */ });

        res.json(rejected);
    } catch (error) {
        console.error('Error rejecting adjustment:', error);
        res.status(500).json({ error: 'Error al rechazar solicitud' });
    }
};
