/**
 * Acceso de soporte de Xyon Platforms (services/supportAccess.js): la empresa lo activa y lo ve todo.
 */
const prisma = require('../lib/prisma');
const supportAccess = require('../services/supportAccess');
const { logAudit } = require('../services/auditService');
const { sendSession } = require('../services/session');
const { createNotification } = require('./notificationController');

const notifyAdmins = async (title, message) => {
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN', active: true }, select: { id: true } });
    await Promise.allSettled(admins.map(a => createNotification(a.id, title, message)));
};

const fmt = (iso) => new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** POST /api/auth/support-login { code } — canjea el código que dio la empresa (un solo uso). */
exports.supportLogin = async (req, res) => {
    try {
        const user = await supportAccess.redeem(req.body?.code);
        if (!user) {
            void logAudit(null, 'SUPPORT_LOGIN_FAILED', 'SUPPORT', null, {}, req);
            return res.status(401).json({ error: 'Código no válido, caducado o ya usado. Pide uno nuevo a la empresa.' });
        }
        void logAudit(user.id, 'SUPPORT_LOGIN', 'SUPPORT', null, {}, req);
        notifyAdmins('Soporte de Xyon Platforms conectado', 'El soporte técnico ha entrado con el acceso que activasteis. Puedes ver lo que hace en Configuración → Soporte.')
            .catch(e => console.error('Support login notice failed:', e.message));
        // El código de la empresa hace de segundo factor: la interfaz no debe pedir activar el MFA
        return sendSession(req, res, { ...user, mfaEnabled: true, isSupport: true });
    } catch (error) {
        console.error('Support login error:', error);
        res.status(500).json({ error: 'No se pudo iniciar la sesión de soporte' });
    }
};

/** GET /api/admin/support-access — estado actual e historial de accesos y acciones del soporte. */
exports.getSupportAccess = async (req, res) => {
    try {
        const state = await supportAccess.getState();
        const support = await prisma.user.findUnique({ where: { email: supportAccess.SUPPORT_EMAIL }, select: { id: true } });
        const granter = state?.grantedBy
            ? await prisma.user.findUnique({ where: { id: state.grantedBy }, select: { name: true } })
            : null;
        const history = await prisma.auditLog.findMany({
            where: {
                OR: [
                    { action: { in: ['SUPPORT_ACCESS_GRANTED', 'SUPPORT_ACCESS_REVOKED', 'SUPPORT_LOGIN', 'SUPPORT_LOGIN_FAILED'] } },
                    ...(support ? [{ actorId: support.id }] : []),
                ],
            },
            orderBy: { createdAt: 'desc' },
            take: 200,
            select: { id: true, createdAt: true, action: true, actorId: true, metadata: true },
        });
        res.json({
            active: supportAccess.isActive(state),
            until: state?.until || null,
            used: !!state?.used,
            grantedAt: state?.grantedAt || null,
            grantedBy: granter?.name || null,
            reason: state?.reason || null,
            maxHours: supportAccess.MAX_HOURS,
            history: history.map(h => ({
                id: h.id, at: h.createdAt, action: h.action,
                byName: h.metadata?.byName || null,
                method: h.metadata?.method || null, path: h.metadata?.path || null,
                reason: h.metadata?.reason || null, until: h.metadata?.until || null,
            })),
        });
    } catch (error) {
        console.error('Get support access error:', error);
        res.status(500).json({ error: 'Failed to fetch support access' });
    }
};

/** POST /api/admin/support-access { hours, reason } — devuelve el código una sola vez. */
exports.grantSupportAccess = async (req, res) => {
    try {
        const reason = String(req.body?.reason || '').trim();
        if (reason.length < 5) return res.status(400).json({ error: 'Indica el motivo (mínimo 5 caracteres)' });
        const me = await prisma.user.findUnique({ where: { id: req.user.userId }, select: { name: true } });
        const result = await supportAccess.grant({ adminId: req.user.userId, hours: req.body?.hours, reason });
        await logAudit(req.user.userId, 'SUPPORT_ACCESS_GRANTED', 'SUPPORT', null, { hours: result.hours, until: result.until, reason, byName: me?.name }, req);
        notifyAdmins('Acceso de soporte activado', `${me?.name || 'Un administrador'} ha dado acceso al soporte de Xyon Platforms hasta el ${fmt(result.until)}. Motivo: ${reason}`)
            .catch(e => console.error('Support grant notice failed:', e.message));
        res.status(201).json(result);
    } catch (error) {
        console.error('Grant support access error:', error);
        res.status(500).json({ error: 'No se pudo activar el acceso de soporte' });
    }
};

/** DELETE /api/admin/support-access — lo cierra al instante (también la sesión abierta). */
exports.revokeSupportAccess = async (req, res) => {
    try {
        const me = await prisma.user.findUnique({ where: { id: req.user.userId }, select: { name: true } });
        await supportAccess.revoke({ adminId: req.user.userId });
        await logAudit(req.user.userId, 'SUPPORT_ACCESS_REVOKED', 'SUPPORT', null, { byName: me?.name }, req);
        res.json({ ok: true });
    } catch (error) {
        console.error('Revoke support access error:', error);
        res.status(500).json({ error: 'No se pudo cerrar el acceso de soporte' });
    }
};
