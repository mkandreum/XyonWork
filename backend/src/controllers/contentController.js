const { PrismaClient } = require('@prisma/client');
const prisma = require('../lib/prisma');
const { createNotification } = require('./notificationController');

// News Management
exports.createNews = async (req, res) => {
    try {
        const { title, summary, content, category, imageUrl } = req.body;
        const news = await prisma.newsItem.create({
            data: { title, summary, content, category, imageUrl }
        });
        res.status(201).json(news);
    } catch (error) {
        console.error("Create news error:", error);
        res.status(500).json({ error: 'Failed to create news' });
    }
};

exports.updateNews = async (req, res) => {
    try {
        const { id } = req.params;
        const { title, summary, content, category, imageUrl } = req.body;
        const news = await prisma.newsItem.update({
            where: { id },
            data: { title, summary, content, category, imageUrl }
        });
        res.json(news);
    } catch (error) {
        console.error("Update news error:", error);
        res.status(500).json({ error: 'Failed to update news' });
    }
};

exports.deleteNews = async (req, res) => {
    try {
        const { id } = req.params;
        await prisma.newsItem.delete({ where: { id } });
        res.json({ message: 'News deleted successfully' });
    } catch (error) {
        console.error("Delete news error:", error);
        res.status(500).json({ error: 'Failed to delete news' });
    }
};

// Payroll Management (Admin)
exports.createPayroll = async (req, res) => {
    try {
        const { userId, month, year, amount, pdfUrl } = req.body;
        if (!require('../utils/safeUrl').isOwnedPrivateFileUrl(pdfUrl, 'payrolls', null, 'ADMIN')) {
            return res.status(400).json({ error: 'pdfUrl invalido' });
        }
        const payroll = await prisma.payroll.create({
            data: { userId, month, year, amount, pdfUrl, status: 'PAID' }
        });

        // NOTIFICATION: Notify user
        await createNotification(
            userId,
            'Nueva Nómina Disponible',
            `Tu nómina de ${month}/${year} ya está disponible para descargar.`
        );

        res.status(201).json(payroll);
    } catch (error) {
        console.error("Create payroll error:", error);
        res.status(500).json({ error: 'Failed to create payroll' });
    }
};

// Events Management
exports.getAllEvents = async (req, res) => {
    try {
        const events = await prisma.event.findMany({
            where: {
                date: { gte: new Date() }
            },
            orderBy: { date: 'asc' },
            take: 10
        });
        res.json(events);
    } catch (error) {
        console.error("Get events error:", error);
        res.status(500).json({ error: 'Failed to fetch events' });
    }
};

exports.createEvent = async (req, res) => {
    try {
        const { title, description, date, location } = req.body;
        const event = await prisma.event.create({
            data: { title, description, date: new Date(date), location }
        });
        res.status(201).json(event);
    } catch (error) {
        console.error("Create event error:", error);
        res.status(500).json({ error: 'Failed to create event' });
    }
};

exports.updateEvent = async (req, res) => {
    try {
        const { id } = req.params;
        const { title, description, date, location } = req.body;
        const data = {};
        if (typeof title === 'string' && title.trim()) data.title = title.trim();
        if (description !== undefined) data.description = description;
        if (location !== undefined) data.location = location;
        if (date !== undefined) {
            const parsed = new Date(date);
            if (isNaN(parsed.getTime())) return res.status(400).json({ error: 'Fecha no válida' });
            data.date = parsed;
        }
        const event = await prisma.event.update({ where: { id }, data });
        res.json(event);
    } catch (error) {
        if (error && error.code === 'P2025') return res.status(404).json({ error: 'Evento no encontrado' });
        console.error("Update event error:", error);
        res.status(500).json({ error: 'Failed to update event' });
    }
};

exports.deleteEvent = async (req, res) => {
    try {
        const { id } = req.params;
        await prisma.event.delete({ where: { id } });
        res.json({ message: 'Event deleted successfully' });
    } catch (error) {
        console.error("Delete event error:", error);
        res.status(500).json({ error: 'Failed to delete event' });
    }
};

// Holidays Management

/** GET /api/holidays?year=YYYY — festivos del año (por defecto el actual). Los usan calendarios e informes. */
exports.listHolidays = async (req, res) => {
    try {
        const y = parseInt(req.query.year, 10);
        const year = Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : new Date().getFullYear();
        const holidays = await prisma.holiday.findMany({ where: { year }, orderBy: { date: 'asc' } });
        res.json(holidays);
    } catch (error) {
        console.error('List holidays error:', error);
        res.status(500).json({ error: 'No se pudieron cargar los festivos' });
    }
};

/** POST /api/admin/holidays { name, date: YYYY-MM-DD } */
exports.createHoliday = async (req, res) => {
    try {
        const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(req.body?.date || ''));
        if (!name || name.length > 80) return res.status(400).json({ error: 'Indica el nombre del festivo (máximo 80 caracteres)' });
        if (!m) return res.status(400).json({ error: 'La fecha debe tener formato YYYY-MM-DD' });
        // Mediodía UTC: el día natural es el mismo en cualquier zona horaria de España
        const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
        if (date.getUTCMonth() !== Number(m[2]) - 1 || date.getUTCFullYear() < 2000 || date.getUTCFullYear() > 2100) {
            return res.status(400).json({ error: 'Fecha no válida' });
        }
        const clash = await prisma.holiday.findFirst({ where: { year: date.getUTCFullYear(), date: { gte: new Date(date.getTime() - 12 * 3600e3), lt: new Date(date.getTime() + 12 * 3600e3) } } });
        if (clash) return res.status(409).json({ error: 'Ya hay un festivo ese día' });
        const holiday = await prisma.holiday.create({ data: { name, date, year: date.getUTCFullYear() } });
        res.status(201).json(holiday);
    } catch (error) {
        console.error('Create holiday error:', error);
        res.status(500).json({ error: 'No se pudo crear el festivo' });
    }
};

/** DELETE /api/admin/holidays/:id */
exports.deleteHoliday = async (req, res) => {
    try {
        await prisma.holiday.delete({ where: { id: req.params.id } });
        res.json({ success: true });
    } catch (error) {
        if (error && error.code === 'P2025') return res.status(404).json({ error: 'Festivo no encontrado' });
        console.error('Delete holiday error:', error);
        res.status(500).json({ error: 'No se pudo eliminar el festivo' });
    }
};

exports.getNextHoliday = async (req, res) => {
    try {
        const today = new Date();
        const holiday = await prisma.holiday.findFirst({
            where: {
                date: { gte: today }
            },
            orderBy: { date: 'asc' }
        });
        res.json(holiday);
    } catch (error) {
        console.error("Get next holiday error:", error);
        res.status(500).json({ error: 'Failed to fetch holiday' });
    }
};
