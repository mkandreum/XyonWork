// Servicio para seleccionar el turno que corresponde a un fichaje
const prisma = require('../lib/prisma');
const { detectTurno } = require('./smartScheduleService');
const { WEEKDAY_KEYS } = require('./shiftValidation');

const DAY_NAMES = ['DOMINGO', 'LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO'];
// Distancia máxima (min) entre la hora de fichaje y la entrada de un turno para asignarlo
// cuando el departamento tiene varios turnos ese día
const MAX_DIFF_MINUTES = 120;

function timeToMinutes(timeStr) {
    if (!timeStr) return null;
    const [h, m] = timeStr.split(':').map(Number);
    return h * 60 + m;
}

/**
 * ¿El turno está activo el día de la semana de `date`? Un horario especial de ese día de la semana
 * (scheduleOverrides.scheduleLunes…) lo activa aunque no esté en activeDays; "día libre" lo desactiva.
 */
function isShiftActiveOn(shift, date) {
    if (!shift) return false;
    const weekday = shift.scheduleOverrides && typeof shift.scheduleOverrides === 'object' ? shift.scheduleOverrides[WEEKDAY_KEYS[date.getDay()]] : null;
    if (weekday && typeof weekday === 'object') return weekday.dayOff !== true;
    if (!shift.activeDays) return false;
    const dayName = DAY_NAMES[date.getDay()];
    return shift.activeDays.split(',').map(d => d.trim()).includes(dayName);
}

/**
 * Dado un array de DepartmentShift y un fichaje, selecciona el turno que corresponde:
 *  1. Un único turno activo ese día: es ese, esté la hora de fichaje cerca o lejos (así una
 *     llegada con horas de retraso se detecta como tarde en vez de quedarse sin turno).
 *  2. Varios turnos: el partido cuyo tramo (mañana/tarde) encaja, o el de entrada más cercana
 *     (tolerancia primero, luego hasta MAX_DIFF_MINUTES).
 * @param {Array} shifts - Todos los DepartmentShift del departamento
 * @param {Date} fichajeDate - Fecha/hora del fichaje
 * @returns {Object|null}
 */
function selectClosestShift(shifts, fichajeDate) {
    if (!Array.isArray(shifts) || shifts.length === 0) return null;

    const fichajeMinutes = fichajeDate.getHours() * 60 + fichajeDate.getMinutes();
    const activeShifts = shifts.filter(shift => isShiftActiveOn(shift, fichajeDate));
    if (activeShifts.length === 0) return null;
    if (activeShifts.length === 1) return activeShifts[0];

    const splitShifts = activeShifts.filter(s => s.horaEntradaTarde && s.horaSalidaMañana);
    const continuousShifts = activeShifts.filter(s => !s.horaEntradaTarde && !s.horaSalidaMañana);

    for (const shift of splitShifts) {
        const turnoInfo = detectTurno(fichajeDate, shift);
        if (turnoInfo && turnoInfo.turno !== 'FLEXIBLE') {
            const diff = Math.abs(fichajeMinutes - timeToMinutes(turnoInfo.expectedEntry));
            if (diff <= (shift.toleranciaMinutos || 10) || diff <= 60) return shift;
        }
    }

    const candidates = [...continuousShifts, ...splitShifts];
    let best = null;
    let minDiff = Infinity;
    // Primero uno dentro de la tolerancia; si no, el más cercano con límite
    for (const limitOf of [(s) => s.toleranciaMinutos ?? 10, () => MAX_DIFF_MINUTES]) {
        for (const shift of candidates) {
            const diff = Math.abs(fichajeMinutes - timeToMinutes(shift.horaEntrada));
            if (diff <= limitOf(shift) && diff < minDiff) { best = shift; minDiff = diff; }
        }
        if (best) break;
    }
    return best;
}

/** Turno asignado por el responsable para ese día si existe; si no, el más cercano. */
function resolveShiftForDay(shifts, date, assignedShiftId) {
    if (assignedShiftId && Array.isArray(shifts)) {
        const assigned = shifts.find(s => s.id === assignedShiftId);
        if (assigned) return assigned;
    }
    return selectClosestShift(shifts, date);
}

/** YYYY-MM-DD local de la fecha de una asignación (se guarda a medianoche de la fecha elegida). */
function assignmentKey(date) {
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Turnos asignados (UserShiftAssignment) entre dos fechas locales YYYY-MM-DD, inclusive.
 * @returns {Promise<Map<string, Map<string, string>>>} userId -> (fecha -> shiftId)
 */
async function loadAssignmentMaps(userIds, fromStr, toStr) {
    const maps = new Map();
    if (!userIds || userIds.length === 0) return maps;
    // Margen de un día a cada lado: el filtro exacto se hace por clave local
    const from = new Date(`${fromStr}T00:00:00`);
    from.setDate(from.getDate() - 1);
    const to = new Date(`${toStr}T00:00:00`);
    to.setDate(to.getDate() + 2);
    const rows = await prisma.userShiftAssignment.findMany({
        where: { userId: { in: userIds }, date: { gte: from, lt: to } },
        select: { userId: true, shiftId: true, date: true }
    });
    for (const r of rows) {
        const key = assignmentKey(r.date);
        if (key < fromStr || key > toStr) continue;
        if (!maps.has(r.userId)) maps.set(r.userId, new Map());
        maps.get(r.userId).set(key, r.shiftId);
    }
    return maps;
}

module.exports = { selectClosestShift, resolveShiftForDay, loadAssignmentMaps, assignmentKey, isShiftActiveOn, timeToMinutes };
