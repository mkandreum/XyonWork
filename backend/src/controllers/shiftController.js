const prisma = require('../lib/prisma');
const { validateShift, withWeekdayFields, WEEKDAY_KEYS } = require('../services/shiftValidation');

/** GET /api/department-shifts/:department — turnos de un departamento (propio, o cualquiera si es ADMIN) */
exports.list = async (req, res) => {
    try {
        if (req.user.role !== 'ADMIN' && req.params.department !== req.user.department) {
            return res.status(403).json({ error: 'No autorizado' });
        }
        const shifts = await prisma.departmentShift.findMany({
            where: { department: req.params.department },
            orderBy: { name: 'asc' }
        });
        res.json(shifts.map(withWeekdayFields));
    } catch (e) {
        console.error('Error fetching shifts:', e);
        res.status(500).json({ error: 'Error al obtener los turnos' });
    }
};

/** POST /api/department-shifts — solo ADMIN */
exports.create = async (req, res) => {
    try {
        const department = typeof req.body?.department === 'string' ? req.body.department.trim() : '';
        if (!department) return res.status(400).json({ error: 'El departamento es obligatorio' });
        const checked = validateShift(req.body);
        if (checked.error) return res.status(400).json({ error: checked.error });

        const shift = await prisma.departmentShift.create({ data: { department, ...checked.data } });
        res.status(201).json(withWeekdayFields(shift));
    } catch (e) {
        if (e && e.code === 'P2002') return res.status(409).json({ error: 'Ya existe un turno con ese nombre en el departamento' });
        console.error('Error creating department shift:', e);
        res.status(500).json({ error: 'Error al crear turno' });
    }
};

/** PUT /api/department-shifts/:id — solo ADMIN; los campos que no se envían se conservan */
exports.update = async (req, res) => {
    try {
        const current = await prisma.departmentShift.findUnique({ where: { id: req.params.id } });
        if (!current) return res.status(404).json({ error: 'Turno no encontrado' });

        const merged = { ...current };
        for (const k of ['name', 'activeDays', 'horaEntrada', 'horaSalida', 'horaEntradaTarde', 'horaSalidaMañana', 'toleranciaMinutos', 'flexibleSchedule', 'scheduleOverrides', ...WEEKDAY_KEYS]) {
            if (req.body && req.body[k] !== undefined) merged[k] = req.body[k];
        }
        const checked = validateShift(merged);
        if (checked.error) return res.status(400).json({ error: checked.error });

        const shift = await prisma.departmentShift.update({ where: { id: current.id }, data: checked.data });
        res.json(withWeekdayFields(shift));
    } catch (e) {
        if (e && e.code === 'P2002') return res.status(409).json({ error: 'Ya existe un turno con ese nombre en el departamento' });
        console.error('Error updating department shift:', e);
        res.status(500).json({ error: 'Error al actualizar turno' });
    }
};

/** DELETE /api/department-shifts/:id — solo ADMIN (las asignaciones se borran en cascada) */
exports.remove = async (req, res) => {
    try {
        await prisma.departmentShift.delete({ where: { id: req.params.id } });
        res.json({ success: true, message: 'Turno eliminado' });
    } catch (e) {
        if (e && e.code === 'P2025') return res.status(404).json({ error: 'Turno no encontrado' });
        console.error('Error deleting department shift:', e);
        res.status(500).json({ error: 'Error al eliminar turno' });
    }
};
