const { PrismaClient } = require('@prisma/client');
const prisma = require('../lib/prisma');
const { sendPushToUser } = require('../services/pushService');
const realtime = require('../services/realtime');

// Internal helper to create notifications
const createNotification = async (userId, title, message) => {
    try {
        console.log(`🔔 [NOTIFICATION] Creating notification for user ${userId}: ${title}`);
        const created = await prisma.notification.create({
            data: {
                userId,
                title,
                message,
                read: false,
                date: new Date()
            }
        });
        console.log(`✅ [NOTIFICATION] Notification created successfully for user ${userId}`);

        // Tiempo real: a las apps con la conexión abierta les llega en el acto (sin Firebase)
        realtime.publish(userId, 'notification', {
            id: created.id, title: created.title, message: created.message, date: created.date
        }, created.id);

        // Fire-and-forget push delivery if configured
        sendPushToUser(userId, {
            title,
            body: message,
            url: '/notifications'
        }).catch((err) => {
            console.error('❌ [NOTIFICATION] Error sending push notification:', err);
        });

        return created;
    } catch (error) {
        console.error('❌ [NOTIFICATION] Error creating notification:', error);
    }
};

const getNotifications = async (req, res) => {
    try {
        const userId = req.user.userId;

        const notifications = await prisma.notification.findMany({
            where: { userId },
            orderBy: { date: 'desc' },
            take: 20 // Limit to last 20
        });

        // Count unread
        const unreadCount = await prisma.notification.count({
            where: { userId, read: false }
        });


        res.json({ notifications, unreadCount });
    } catch (error) {
        console.error('❌ [NOTIFICATION] Error getting notifications:', error);
        res.status(500).json({ error: 'Error getting notifications' });
    }
};

/**
 * GET /api/notifications/stream — avisos en tiempo real (Server-Sent Events).
 * La app lo mantiene abierto y reconecta sola; con Last-Event-ID recibe lo no leído que se perdió.
 */
const stream = async (req, res) => {
    const userId = req.user.userId;
    res.status(200).set({
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no' // nginx/Traefik: no acumular la respuesta
    });
    res.flushHeaders();
    res.write('retry: 5000\n\n');
    realtime.subscribe(userId, res);
    res.write(realtime.format('ready', { at: new Date().toISOString() }));

    // Recuperar lo que se creó mientras estuvo desconectada
    const lastId = String(req.headers['last-event-id'] || '').slice(0, 64);
    if (lastId) {
        try {
            const last = await prisma.notification.findFirst({ where: { id: lastId, userId }, select: { date: true } });
            if (last) {
                const missed = await prisma.notification.findMany({
                    where: { userId, read: false, date: { gt: last.date } },
                    orderBy: { date: 'asc' }, take: 20
                });
                for (const n of missed) res.write(realtime.format('notification', { id: n.id, title: n.title, message: n.message, date: n.date }, n.id));
            }
        } catch (e) {
            console.error('Realtime catch-up failed:', e.message);
        }
    }
};

const markAsRead = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.userId;

        const result = await prisma.notification.updateMany({
            where: { id, userId },
            data: { read: true }
        });

        if (result.count === 0) {
            return res.status(404).json({ error: 'Notification not found' });
        }

        res.json({ success: true });
    } catch (error) {
        console.error('Error marking notification as read:', error);
        res.status(500).json({ error: 'Error processing request' });
    }
};

const markAllAsRead = async (req, res) => {
    try {
        const userId = req.user.userId;
        await prisma.notification.updateMany({
            where: { userId, read: false },
            data: { read: true }
        });
        res.json({ success: true });
    } catch (error) {
        console.error('Error marking all as read:', error);
        res.status(500).json({ error: 'Error processing request' });
    }
};

const deleteNotification = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.userId;

        // Ensure user owns the notification
        const notification = await prisma.notification.findUnique({ where: { id } });
        if (!notification || notification.userId !== userId) {
            return res.status(403).json({ error: 'Not authorized' });
        }

        await prisma.notification.delete({ where: { id } });
        res.json({ success: true });
    } catch (error) {
        console.error('Error deleting notification:', error);
        res.status(500).json({ error: 'Error deleting notification' });
    }
};

module.exports = {
    createNotification, // Exported for internal use
    stream,
    getNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification
};
