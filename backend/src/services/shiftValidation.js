/**
 * Validación y normalización de turnos (DepartmentShift). Una sola fuente para todas las rutas
 * que crean o editan turnos, para que el cálculo de tarde/anticipada reciba siempre datos válidos.
 */
const VALID_DAYS = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'DOMINGO'];
const DEFAULT_DAYS = 'LUNES,MARTES,MIERCOLES,JUEVES,VIERNES';
const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

// Excepciones por día de la semana (JSON en DepartmentShift.scheduleOverrides). Las claves por fecha
// (YYYY-MM-DD) conviven en el mismo objeto.
const WEEKDAY_KEYS = ['scheduleDomingo', 'scheduleLunes', 'scheduleMartes', 'scheduleMiercoles', 'scheduleJueves', 'scheduleViernes', 'scheduleSabado'];

const normalizeTime = (v) => {
    const m = TIME_RE.exec(String(v ?? '').trim());
    return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
};
const toMinutes = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

/** Valida un horario especial de un día de la semana; devuelve { error } o { value } (null = sin excepción). */
function normalizeDayOverride(o) {
    if (o === null || o === undefined) return { value: null };
    if (typeof o !== 'object' || Array.isArray(o)) return { error: 'El horario de un día debe ser un objeto' };
    if (o.dayOff === true) return { value: { dayOff: true } };
    const out = {};
    for (const k of ['horaEntrada', 'horaSalida', 'horaEntradaTarde', 'horaSalidaMañana']) {
        if (o[k] === undefined || o[k] === null || o[k] === '') { if (k.endsWith('Tarde') || k.endsWith('Mañana')) out[k] = null; continue; }
        const t = normalizeTime(o[k]);
        if (!t) return { error: 'Formato de hora inválido en el horario de un día. Use HH:mm' };
        out[k] = t;
    }
    if (out.horaEntrada && out.horaSalida && out.horaEntrada === out.horaSalida) return { error: 'La entrada y la salida de un día no pueden coincidir' };
    if (!!out.horaEntradaTarde !== !!out['horaSalidaMañana']) return { error: 'En el horario partido de un día indica salida de mañana y entrada de tarde' };
    if (o.toleranciaMinutos !== undefined && o.toleranciaMinutos !== null && o.toleranciaMinutos !== '') {
        const t = Number(o.toleranciaMinutos);
        if (!Number.isInteger(t) || t < 0 || t > 240) return { error: 'La tolerancia de un día debe estar entre 0 y 240 minutos' };
        out.toleranciaMinutos = t;
    }
    if (o.flexibleSchedule === true) out.flexibleSchedule = true;
    return { value: Object.keys(out).length ? out : null };
}

/** Copia del turno con las excepciones semanales como campos planos (scheduleLunes…): lo que esperan web y calendario. */
function withWeekdayFields(shift) {
    if (!shift) return shift;
    const so = shift.scheduleOverrides && typeof shift.scheduleOverrides === 'object' ? shift.scheduleOverrides : {};
    const flat = {};
    for (const k of WEEKDAY_KEYS) flat[k] = so[k] ?? null;
    return { ...shift, ...flat };
}

/**
 * @param {object} input - campos del turno (en una edición, ya mezclados con los actuales)
 * @returns {{ error: string } | { data: object }}
 */
function validateShift(input) {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name || name.length > 60) return { error: 'El nombre del turno es obligatorio (máximo 60 caracteres)' };

    const horaEntrada = normalizeTime(input.horaEntrada);
    const horaSalida = normalizeTime(input.horaSalida);
    if (!horaEntrada || !horaSalida) return { error: 'Hora de entrada y de salida obligatorias con formato HH:mm' };
    if (horaEntrada === horaSalida) return { error: 'La hora de entrada y la de salida no pueden coincidir' };

    const hasMorningExit = input.horaSalidaMañana !== undefined && input.horaSalidaMañana !== null && input.horaSalidaMañana !== '';
    const hasAfternoonEntry = input.horaEntradaTarde !== undefined && input.horaEntradaTarde !== null && input.horaEntradaTarde !== '';
    let horaSalidaMañana = null;
    let horaEntradaTarde = null;
    if (hasMorningExit !== hasAfternoonEntry) {
        return { error: 'En un horario partido indica la salida de la mañana y la entrada de la tarde' };
    }
    if (hasMorningExit) {
        horaSalidaMañana = normalizeTime(input.horaSalidaMañana);
        horaEntradaTarde = normalizeTime(input.horaEntradaTarde);
        if (!horaSalidaMañana || !horaEntradaTarde) return { error: 'Formato de hora inválido en el horario partido. Use HH:mm' };
        const [e, sm, et, s] = [horaEntrada, horaSalidaMañana, horaEntradaTarde, horaSalida].map(toMinutes);
        if (!(e < sm && sm < et && et < s)) {
            return { error: 'El horario partido debe ir en orden: entrada, salida de mañana, entrada de tarde y salida' };
        }
    }

    let tolerancia = 10;
    if (input.toleranciaMinutos !== undefined && input.toleranciaMinutos !== null && input.toleranciaMinutos !== '') {
        tolerancia = Number(input.toleranciaMinutos);
        if (!Number.isInteger(tolerancia) || tolerancia < 0 || tolerancia > 240) {
            return { error: 'La tolerancia debe ser un número entero de minutos entre 0 y 240' };
        }
    }

    const rawDays = String(input.activeDays ?? DEFAULT_DAYS).split(',').map(d => d.trim().toUpperCase()).filter(Boolean);
    const bad = rawDays.find(d => !VALID_DAYS.includes(d));
    if (bad) return { error: `Día inválido: ${bad}. Valores válidos: ${VALID_DAYS.join(', ')}` };
    if (rawDays.length === 0) return { error: 'Selecciona al menos un día de la semana' };
    const activeDays = VALID_DAYS.filter(d => rawDays.includes(d)).join(',');

    const so = input.scheduleOverrides;
    if (so !== undefined && so !== null && (typeof so !== 'object' || Array.isArray(so))) {
        return { error: 'scheduleOverrides debe ser un objeto' };
    }
    // Los campos planos scheduleLunes… (web) se guardan dentro de scheduleOverrides
    const overrides = so ? { ...so } : {};
    for (const key of WEEKDAY_KEYS) {
        if (!(key in input)) continue;
        const r = normalizeDayOverride(input[key]);
        if (r.error) return { error: r.error };
        if (r.value) overrides[key] = r.value; else delete overrides[key];
    }

    return {
        data: {
            name,
            activeDays,
            horaEntrada,
            horaSalida,
            horaEntradaTarde,
            horaSalidaMañana,
            toleranciaMinutos: tolerancia,
            flexibleSchedule: input.flexibleSchedule === true,
            scheduleOverrides: Object.keys(overrides).length ? overrides : null
        }
    };
}

module.exports = { validateShift, normalizeTime, normalizeDayOverride, withWeekdayFields, WEEKDAY_KEYS, VALID_DAYS, DEFAULT_DAYS };
