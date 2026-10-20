const { PrismaClient } = require('@prisma/client');
const { traceContext } = require('../services/fichajeTrace');
const prisma = require('../lib/prisma');
const { getLocalMidnight } = require('../utils/fichajeUtils');
const { logAudit, AUDIT_ACTIONS } = require('../services/auditService');
const { notifyUser } = require('../services/notificationService');
const { helpers: dayHelpers } = require('./fichajeAdminController');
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

/**
 * POST /api/fichaje-adjustments
 * Crear solicitud de ajuste de fichaje (empleado)
 */
exports.create = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { fichajeId, requestedTimestamp, reason } = req.body;
        const kind = req.body.kind === 'ADD_EXIT' ? 'ADD_EXIT' : 'EDIT';

        if (!fichajeId || !requestedTimestamp || !reason) {
            return res.status(400).json({
                error: 'Se requieren fichajeId, requestedTimestamp y reason'
            });
        }

        if (reason.trim().length < 5) {
            return res.status(400).json({
                error: 'El motivo debe tener al menos 5 caracteres'
            });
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

        if (kind === 'ADD_EXIT') {
            // Salida olvidada: debe ser una entrada abierta (la última del empleado), la hora pedida va después de
            // la entrada, el mismo día y no en el futuro.
            const requested = new Date(requestedTimestamp);
            if (isNaN(requested.getTime())) return res.status(400).json({ error: 'Hora de salida no válida' });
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
                requestedTimestamp: new Date(requestedTimestamp),
                reason: reason.trim(),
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
                reason: reason.trim().slice(0, 140)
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
        if (managerRole === 'MANAGER') {
            const manager = await prisma.user.findUnique({
                where: { id: managerId },
                select: { department: true }
            });

            if (manager.department !== adjustment.user.department) {
                return res.status(403).json({ error: 'No puedes aprobar solicitudes de otro departamento' });
            }
        }

        // Nadie aprueba sus propias correcciones (un responsable lo pide a administración)
        if (adjustment.userId === managerId && managerRole !== 'ADMIN') {
            return res.status(403).json({ error: 'No puedes aprobar tus propias solicitudes; pídeselo a un administrador' });
        }

        // Use transaction: update adjustment + update fichaje timestamp
        const result = await prisma.$transaction(async (tx) => {
            // 1. Approve the adjustment
            const approved = await tx.fichajeAdjustment.update({
                where: { id },
                data: {
                    status: 'APPROVED',
                    managerId,
                    resolvedAt: new Date()
                }
            });

            // 2. Update the fichaje timestamp (trazado: quién aprueba y el motivo del empleado)
            await traceContext(tx, managerId, `Ajuste aprobado: ${adjustment.reason || ''}`);
            if (adjustment.kind === 'ADD_EXIT') {
                // Salida olvidada: se crea el fichaje SALIDA (origen MANUAL) si el día sigue siendo válido
                const existing = await dayHelpers.loadDay(tx, adjustment.userId, adjustment.requestedTimestamp);
                dayHelpers.validateDay([...existing, { tipo: 'SALIDA', timestamp: adjustment.requestedTimestamp }]);
                const created = await tx.fichaje.create({
                    data: { source: 'MANUAL', userId: adjustment.userId, tipo: 'SALIDA', timestamp: adjustment.requestedTimestamp, department: adjustment.user.department }
                });
                adjustment.createdFichajeId = created.id;
            } else {
                await tx.fichaje.update({
                    where: { id: adjustment.fichajeId },
                    data: { timestamp: adjustment.requestedTimestamp }
                });
            }

            return approved;
        });

        await logAudit(managerId, adjustment.kind === 'ADD_EXIT' ? AUDIT_ACTIONS.FICHAJE_MANUAL_CREATED : AUDIT_ACTIONS.FICHAJE_ADJUSTMENT_APPROVED, 'FICHAJE',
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
        const { rejectionReason } = req.body;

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
        if (managerRole === 'MANAGER') {
            const manager = await prisma.user.findUnique({
                where: { id: managerId },
                select: { department: true }
            });

            if (manager.department !== adjustment.user.department) {
                return res.status(403).json({ error: 'No puedes rechazar solicitudes de otro departamento' });
            }
        }

        const rejected = await prisma.fichajeAdjustment.update({
            where: { id },
            data: {
                status: 'REJECTED',
                managerId,
                rejectionReason: rejectionReason || null,
                resolvedAt: new Date()
            },
            include: {
                fichaje: true,
                user: { select: { id: true, name: true, email: true, department: true } },
                manager: { select: { id: true, name: true } }
            }
        });

        notifyUser(adjustment.userId, 'FICHAJE_ADJUSTMENT_REJECTED', { date: dateLabel(adjustment.requestedTimestamp), reason: rejectionReason || '' }).catch(() => { /* no crítico */ });

        res.json(rejected);
    } catch (error) {
        console.error('Error rejecting adjustment:', error);
        res.status(500).json({ error: 'Error al rechazar solicitud' });
    }
};
