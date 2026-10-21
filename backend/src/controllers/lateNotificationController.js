const prisma = require('../lib/prisma');
const { sendTemplateEmail } = require('../services/emailService');
const { createNotification } = require('./notificationController');
const { logAudit, AUDIT_ACTIONS } = require('../services/auditService');

const TZ = process.env.REPORT_TIMEZONE || 'Europe/Madrid';
const dateLabel = (d) => new Date(d).toLocaleDateString('es-ES', { timeZone: TZ });
const timeLabel = (d) => new Date(d).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: TZ });

const MAX_JUSTIFICATION = 1000;

const include = {
    user: { select: { id: true, name: true, email: true } },
    manager: { select: { id: true, name: true, email: true } },
    fichaje: true
};

/**
 * POST /api/late-notifications
 * Crear aviso de llegada tarde (solo responsables del departamento y administradores).
 * El destinatario es siempre el dueño del fichaje: el userId del body solo se admite si coincide.
 */
exports.createLateNotification = async (req, res) => {
    try {
        const managerId = req.user.userId;
        const role = req.user.role;
        const { userId, fichajeId } = req.body || {};

        if (role !== 'MANAGER' && role !== 'ADMIN') {
            return res.status(403).json({ error: 'Solo un responsable o un administrador puede enviar avisos' });
        }
        if (typeof fichajeId !== 'string' || !fichajeId) {
            return res.status(400).json({ error: 'fichajeId es obligatorio' });
        }

        const fichaje = await prisma.fichaje.findUnique({
            where: { id: fichajeId },
            include: { user: true }
        });
        if (!fichaje) {
            return res.status(404).json({ error: 'Fichaje no encontrado' });
        }
        if (userId && userId !== fichaje.userId) {
            return res.status(400).json({ error: 'El fichaje no pertenece a ese usuario' });
        }
        if (fichaje.tipo !== 'ENTRADA') {
            return res.status(400).json({ error: 'Solo se puede avisar de una llegada tarde sobre una entrada' });
        }
        if (fichaje.userId === managerId) {
            return res.status(400).json({ error: 'No puedes enviarte un aviso a ti mismo' });
        }

        const manager = await prisma.user.findUnique({
            where: { id: managerId },
            select: { department: true, role: true, name: true }
        });
        if (manager.role !== 'ADMIN' && manager.department !== fichaje.user.department) {
            return res.status(403).json({ error: 'No puedes enviar notificaciones a usuarios de otro departamento' });
        }
        if (fichaje.user.active === false) {
            return res.status(400).json({ error: 'El usuario esta desactivado' });
        }

        // Un aviso por fichaje (la unicidad real la da el índice; esto evita el 500 en el caso normal)
        const existing = await prisma.lateArrivalNotification.findFirst({ where: { fichajeId } });
        if (existing) {
            return res.status(400).json({ error: 'Ya existe una notificación para este fichaje' });
        }

        const notification = await prisma.lateArrivalNotification.create({
            data: {
                userId: fichaje.userId,
                managerId,
                fichajeId,
                fecha: fichaje.timestamp
            },
            include
        });

        await logAudit(managerId, AUDIT_ACTIONS.LATE_NOTICE_SENT, 'LATE_NOTICE', notification.id,
            { targetUserId: fichaje.userId, fichajeId }, req).catch(() => { /* no crítico */ });

        // Avisos al empleado: un fallo de correo o de push no deshace el aviso ya registrado
        const who = manager.role === 'ADMIN' ? 'el administrador' : manager.name;
        try {
            await createNotification(
                fichaje.userId,
                'Aviso de llegada tarde',
                `Tu responsable ${who} ha registrado una llegada tarde el ${dateLabel(fichaje.timestamp)}. Por favor, justifica la incidencia.`
            );
        } catch (e) {
            console.error('Late notice: in-app notification failed:', e.message);
        }
        try {
            await sendTemplateEmail(notification.user.email, 'LATE_ARRIVAL', {
                employeeName: notification.user.name,
                managerName: manager.name,
                date: dateLabel(fichaje.timestamp),
                time: timeLabel(fichaje.timestamp)
            });
        } catch (e) {
            console.error('Late notice: email failed:', e.message);
        }

        res.status(201).json(notification);
    } catch (error) {
        console.error('Error creating late notification:', error);
        res.status(500).json({ error: 'Error al crear notificación' });
    }
};

/**
 * GET /api/late-notifications
 * Avisos recibidos por el usuario autenticado
 */
exports.getLateNotifications = async (req, res) => {
    try {
        const notifications = await prisma.lateArrivalNotification.findMany({
            where: { userId: req.user.userId },
            include: {
                manager: { select: { id: true, name: true, email: true } },
                fichaje: true
            },
            orderBy: { createdAt: 'desc' }
        });
        res.json(notifications);
    } catch (error) {
        console.error('Error getting late notifications:', error);
        res.status(500).json({ error: 'Error al obtener notificaciones' });
    }
};

/**
 * POST /api/late-notifications/:id/justify
 * El empleado justifica su llegada tarde
 */
exports.justifyLateArrival = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.userId;
        const justificacion = typeof req.body?.justificacion === 'string' ? req.body.justificacion.trim() : '';

        if (!justificacion) {
            return res.status(400).json({ error: 'La justificación es obligatoria' });
        }
        if (justificacion.length > MAX_JUSTIFICATION) {
            return res.status(400).json({ error: `La justificación no puede superar ${MAX_JUSTIFICATION} caracteres` });
        }

        const notification = await prisma.lateArrivalNotification.findUnique({ where: { id } });
        if (!notification) {
            return res.status(404).json({ error: 'Notificación no encontrada' });
        }
        if (notification.userId !== userId) {
            return res.status(403).json({ error: 'No autorizado' });
        }
        if (notification.justificado) {
            return res.status(400).json({ error: 'Este aviso ya está justificado' });
        }

        const updated = await prisma.lateArrivalNotification.update({
            where: { id },
            data: { justificado: true, justificacionTexto: justificacion, leido: true },
            include
        });

        try {
            await createNotification(
                notification.managerId,
                'Justificación de llegada tarde',
                `${updated.user.name} ha justificado su llegada tarde del ${dateLabel(notification.fecha)}: "${justificacion}"`
            );
        } catch (e) {
            console.error('Late notice: manager notification failed:', e.message);
        }

        res.json(updated);
    } catch (error) {
        console.error('Error justifying late arrival:', error);
        res.status(500).json({ error: 'Error al justificar llegada tarde' });
    }
};

/**
 * GET /api/late-notifications/sent
 * Avisos enviados por el responsable (o administrador)
 */
exports.getSentNotifications = async (req, res) => {
    try {
        const managerId = req.user.userId;
        if (req.user.role !== 'MANAGER' && req.user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'No autorizado' });
        }

        const notifications = await prisma.lateArrivalNotification.findMany({
            where: { managerId },
            include: {
                user: { select: { id: true, name: true, email: true, department: true } },
                fichaje: true
            },
            orderBy: { createdAt: 'desc' }
        });
        res.json(notifications);
    } catch (error) {
        console.error('Error getting sent notifications:', error);
        res.status(500).json({ error: 'Error al obtener notificaciones enviadas' });
    }
};

/**
 * PUT /api/late-notifications/:id/read
 * Marcar el aviso como leído
 */
exports.markAsRead = async (req, res) => {
    try {
        const { id } = req.params;
        const notification = await prisma.lateArrivalNotification.findUnique({ where: { id } });
        if (!notification) {
            return res.status(404).json({ error: 'Notificación no encontrada' });
        }
        if (notification.userId !== req.user.userId) {
            return res.status(403).json({ error: 'No autorizado' });
        }
        const updated = await prisma.lateArrivalNotification.update({ where: { id }, data: { leido: true } });
        res.json(updated);
    } catch (error) {
        console.error('Error marking notification as read:', error);
        res.status(500).json({ error: 'Error al marcar como leída' });
    }
};
