/**
 * Recordatorio de fichaje 30 min antes de la entrada (opt-in: user.shiftReminderEmail).
 * Respeta quien hoy no trabaja: ausencias aprobadas, día libre y turno asignado a otro horario.
 */
const prisma = require('../lib/prisma');
const { notifyUser } = require('./notificationService');
const { getTodayRange, localDateKey } = require('../utils/fichajeUtils');
const { isShiftActiveOn, loadAssignmentMaps, timeToMinutes } = require('./shiftAssignmentService');
const { applyOverrideToShift } = require('./scheduleOverrideService');

const LEAD_MINUTES = 30;
const SLACK_MINUTES = 2; // el bucle corre cada 5 min con ventana de ±2: cada recordatorio cae en una sola pasada

/** ¿La hora de entrada cae en la ventana del recordatorio respecto a `target` (= ahora + antelación)? */
function inReminderWindow(horaEntrada, target) {
    const entry = timeToMinutes(horaEntrada);
    if (entry === null || Number.isNaN(entry)) return false;
    const targetMinutes = target.getHours() * 60 + target.getMinutes();
    return Math.abs(targetMinutes - entry) <= SLACK_MINUTES;
}

async function sendShiftReminders(now = new Date()) {
    // Se recuerda a quien entra dentro de LEAD_MINUTES: el día "objetivo" puede ser mañana (entrada a las 00:10)
    const target = new Date(now.getTime() + LEAD_MINUTES * 60000);
    const targetKey = localDateKey(target);
    const { today, tomorrow } = getTodayRange(target);

    const shifts = await prisma.departmentShift.findMany();
    for (const shift of shifts) {
        if (shift.flexibleSchedule || !isShiftActiveOn(shift, target)) continue;

        const users = await prisma.user.findMany({
            where: { department: shift.department, active: true, shiftReminderEmail: true },
            select: { id: true, email: true, name: true }
        });
        if (users.length === 0) continue;
        const ids = users.map(u => u.id);

        const [overrides, absent, assignments] = await Promise.all([
            prisma.scheduleOverride.findMany({ where: { department: shift.department, date: targetKey, OR: [{ userKey: '' }, { userKey: { in: ids } }] } }),
            prisma.vacationRequest.findMany({
                where: { userId: { in: ids }, status: 'APPROVED', startDate: { lte: tomorrow }, endDate: { gte: today } },
                select: { userId: true, startDate: true, endDate: true }
            }),
            loadAssignmentMaps(ids, targetKey, targetKey)
        ]);
        const deptOverride = overrides.find(o => o.userKey === '');

        for (const user of users) {
            // Excepción de horario del día (la del usuario prevalece sobre la del departamento)
            const override = overrides.find(o => o.userKey === user.id) || deptOverride || null;
            const personal = applyOverrideToShift(shift, override);
            if (!personal) continue; // día libre

            // Ausencia aprobada que cubre el día objetivo
            if (absent.some(a => a.userId === user.id && localDateKey(a.startDate) <= targetKey && localDateKey(a.endDate) >= targetKey)) continue;

            // Turno asignado a otro horario ese día
            const assignedId = assignments.get(user.id)?.get(targetKey);
            if (assignedId && assignedId !== shift.id) continue;

            if (!inReminderWindow(personal.horaEntrada, target)) continue;

            // Ya fichó hoy
            const hasEntry = await prisma.fichaje.findFirst({
                where: { userId: user.id, tipo: 'ENTRADA', timestamp: { gte: today, lt: tomorrow } }
            });
            if (hasEntry) continue;

            // Un recordatorio por día
            const existing = await prisma.notification.findFirst({
                where: { userId: user.id, title: 'Recordatorio de Fichaje', createdAt: { gte: getTodayRange(now).today } }
            });
            if (existing) continue;

            try {
                await notifyUser(
                    user.id,
                    'GENERIC',
                    {
                        title: 'Recordatorio de Fichaje',
                        message: `Tienes ${shift.name} en ${LEAD_MINUTES} minutos. Tu entrada está configurada para las ${personal.horaEntrada}. ¡No olvides fichar!`
                    },
                    { sendEmail: true, sendPush: true }
                );
            } catch (error) {
                console.error(`Error sending shift reminder to user ${user.id}:`, error.message);
            }
        }
    }
}

module.exports = { sendShiftReminders, inReminderWindow, LEAD_MINUTES };
