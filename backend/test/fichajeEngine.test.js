const test = require('node:test');
const assert = require('node:assert');
const { selectClosestShift, resolveShiftForDay } = require('../src/services/shiftAssignmentService');
const { groupFichajesByDay, parseDateParam, weekBounds } = require('../src/utils/fichajeUtils');
const { validateShift } = require('../src/services/shiftValidation');
const { inReminderWindow } = require('../src/services/shiftReminderService');

const WEEKDAYS = 'LUNES,MARTES,MIERCOLES,JUEVES,VIERNES';
const shift = (o) => ({ id: o.name, department: 'IT', activeDays: WEEKDAYS, toleranciaMinutos: 10, flexibleSchedule: false, horaEntradaTarde: null, horaSalidaMañana: null, ...o });
const general = shift({ name: 'General', horaEntrada: '09:00', horaSalida: '18:00' });
const morning = shift({ name: 'Mañana', horaEntrada: '07:00', horaSalida: '15:00' });
const afternoon = shift({ name: 'Tarde', horaEntrada: '15:00', horaSalida: '23:00' });

// 2026-10-21 es miércoles
const at = (h, m = 0, d = 21) => new Date(2026, 9, d, h, m, 0);
const f = (id, tipo, date) => ({ id, tipo, timestamp: date.toISOString() });

test('turno único: una llegada con horas de retraso sigue siendo de ese turno', () => {
    assert.strictEqual(selectClosestShift([general], at(12, 30)).name, 'General');
});

test('turno único inactivo ese día no se asigna', () => {
    assert.strictEqual(selectClosestShift([general], at(9, 0, 24)), null); // sábado
});

test('varios turnos: gana el de entrada más cercana y no se asigna uno lejano', () => {
    assert.strictEqual(selectClosestShift([morning, afternoon], at(14, 50)).name, 'Tarde');
    assert.strictEqual(selectClosestShift([morning, afternoon], at(7, 5)).name, 'Mañana');
    assert.strictEqual(selectClosestShift([morning, afternoon], at(11, 0)), null);
});

test('el turno asignado por el responsable manda sobre el más cercano', () => {
    assert.strictEqual(resolveShiftForDay([morning, afternoon], at(14, 50), 'Mañana').name, 'Mañana');
    assert.strictEqual(resolveShiftForDay([morning, afternoon], at(14, 50), 'inexistente').name, 'Tarde');
});

test('llegada con 3 h de retraso en turno único: tarde, y solo esa entrada marcada', () => {
    const [day] = groupFichajesByDay([f('e', 'ENTRADA', at(12, 0)), f('s', 'SALIDA', at(18, 0))], [general], null);
    assert.strictEqual(day.isLate, true);
    assert.deepStrictEqual(day.lateFichajeIds, ['e']);
    assert.deepStrictEqual(day.earlyFichajeIds, []);
});

test('salida anticipada marca solo la salida', () => {
    const [day] = groupFichajesByDay([f('e', 'ENTRADA', at(9, 0)), f('s', 'SALIDA', at(16, 0))], [general], null);
    assert.strictEqual(day.isLate, false);
    assert.strictEqual(day.isEarlyDeparture, true);
    assert.deepStrictEqual(day.earlyFichajeIds, ['s']);
});

test('horario partido con una sola pareja: día incompleto, no llegada tarde ni salida anticipada', () => {
    const split = shift({ name: 'Partido', horaEntrada: '09:00', horaSalidaMañana: '14:00', horaEntradaTarde: '16:00', horaSalida: '19:00' });
    const [day] = groupFichajesByDay([f('e', 'ENTRADA', at(9, 0)), f('s', 'SALIDA', at(14, 0))], [split], null);
    assert.strictEqual(day.isComplete, false);
    assert.strictEqual(day.isLate, false);
    assert.strictEqual(day.isEarlyDeparture, false);
    assert.strictEqual(day.validationMessage, 'Faltan fichajes para completar el día');
});

test('entrada sin salida en un día pasado dice que falta la salida', () => {
    const [day] = groupFichajesByDay([f('e', 'ENTRADA', at(9, 0, 5))], [general], null);
    assert.strictEqual(day.validationMessage, 'Falta la salida');
    assert.strictEqual(day.isLate, false);
});

test('la asignación del responsable decide a qué turno se compara el día', () => {
    // Entra a las 11:00: sin asignación no hay turno a 120 min; asignado a Mañana (07:00) es tarde
    const none = groupFichajesByDay([f('e', 'ENTRADA', at(11, 0)), f('s', 'SALIDA', at(15, 0))], [morning, afternoon], null)[0];
    assert.strictEqual(none.isLate, false);
    const assigned = groupFichajesByDay([f('e', 'ENTRADA', at(11, 0)), f('s', 'SALIDA', at(15, 0))], [morning, afternoon], null, new Map([['2026-10-21', 'Mañana']]))[0];
    assert.strictEqual(assigned.isLate, true);
});

test('parseDateParam: día local, fin de día, fecha imposible e ISO', () => {
    const start = parseDateParam('2026-10-21');
    assert.deepStrictEqual([start.getFullYear(), start.getMonth(), start.getDate(), start.getHours()], [2026, 9, 21, 0]);
    const end = parseDateParam('2026-10-21', true);
    assert.deepStrictEqual([end.getHours(), end.getMinutes(), end.getSeconds()], [23, 59, 59]);
    assert.strictEqual(parseDateParam('2026-02-31'), null);
    assert.strictEqual(parseDateParam('basura'), null);
    assert.strictEqual(parseDateParam(undefined), null);
    assert.strictEqual(parseDateParam('2026-10-21T10:00:00.000Z').toISOString(), '2026-10-21T10:00:00.000Z');
});

test('weekBounds: lunes a lunes, también cuando la fecha es domingo', () => {
    const { start, end } = weekBounds('2026-10-25'); // domingo
    assert.deepStrictEqual([start.getMonth(), start.getDate(), start.getDay()], [9, 19, 1]);
    assert.deepStrictEqual([end.getMonth(), end.getDate(), end.getDay()], [9, 26, 1]);
    assert.strictEqual(weekBounds('2026-10-21').start.getDate(), 19);
});

test('validateShift: la tolerancia 0 se respeta y los días se normalizan', () => {
    const r = validateShift({ name: ' General ', horaEntrada: '9:00', horaSalida: '18:00', toleranciaMinutos: 0, activeDays: 'viernes, lunes ,LUNES' });
    assert.ifError(r.error);
    assert.strictEqual(r.data.toleranciaMinutos, 0);
    assert.strictEqual(r.data.horaEntrada, '09:00');
    assert.strictEqual(r.data.activeDays, 'LUNES,VIERNES');
    assert.strictEqual(r.data.name, 'General');
});

test('validateShift: rechaza datos que romperían el cálculo', () => {
    const base = { name: 'T', horaEntrada: '09:00', horaSalida: '18:00' };
    assert.ok(validateShift({ ...base, horaEntrada: '25:00' }).error);
    assert.ok(validateShift({ ...base, horaSalida: '09:00' }).error);
    assert.ok(validateShift({ ...base, name: '  ' }).error);
    assert.ok(validateShift({ ...base, toleranciaMinutos: -1 }).error);
    assert.ok(validateShift({ ...base, toleranciaMinutos: 2.5 }).error);
    assert.ok(validateShift({ ...base, activeDays: 'LUNES,FUNDAY' }).error);
    assert.ok(validateShift({ ...base, activeDays: ' , ' }).error);
    assert.ok(validateShift({ ...base, horaSalidaMañana: '14:00' }).error, 'partido incompleto');
    assert.ok(validateShift({ ...base, horaSalidaMañana: '17:00', horaEntradaTarde: '16:00' }).error, 'partido desordenado');
    assert.ifError(validateShift({ ...base, horaSalidaMañana: '14:00', horaEntradaTarde: '16:00' }).error);
});

test('validateShift: un turno de noche (salida menor que entrada) es válido', () => {
    assert.ifError(validateShift({ name: 'Noche', horaEntrada: '22:00', horaSalida: '06:00' }).error);
});

test('inReminderWindow: ventana de ±2 min alrededor de la entrada', () => {
    const t = (h, m) => new Date(2026, 9, 21, h, m);
    assert.strictEqual(inReminderWindow('09:00', t(9, 0)), true);
    assert.strictEqual(inReminderWindow('09:00', t(8, 58)), true);
    assert.strictEqual(inReminderWindow('09:00', t(9, 2)), true);
    assert.strictEqual(inReminderWindow('09:00', t(9, 3)), false);
    assert.strictEqual(inReminderWindow(null, t(9, 0)), false);
});

// ── Horarios por día de la semana (scheduleOverrides.scheduleLunes…) ──
const { withWeekdayFields } = require('../src/services/shiftValidation');
const { isShiftActiveOn } = require('../src/services/shiftAssignmentService');

test('validateShift: los campos planos scheduleViernes… se guardan dentro de scheduleOverrides y vuelven planos', () => {
    const r = validateShift({ name: 'General', horaEntrada: '09:00', horaSalida: '18:00', scheduleViernes: { horaEntrada: '8:00', horaSalida: '15:00' }, scheduleSabado: { dayOff: true } });
    assert.ifError(r.error);
    assert.deepStrictEqual(r.data.scheduleOverrides.scheduleViernes, { horaEntrada: '08:00', horaSalida: '15:00', horaEntradaTarde: null, 'horaSalidaMañana': null });
    assert.deepStrictEqual(r.data.scheduleOverrides.scheduleSabado, { dayOff: true });
    const flat = withWeekdayFields(r.data);
    assert.strictEqual(flat.scheduleViernes.horaSalida, '15:00');
    assert.strictEqual(flat.scheduleLunes, null);
});

test('validateShift: quitar una excepción semanal (null) la elimina y conserva las de fecha', () => {
    const r = validateShift({ name: 'G', horaEntrada: '09:00', horaSalida: '18:00', scheduleOverrides: { '2026-12-24': { dayOff: true }, scheduleLunes: { dayOff: true } }, scheduleLunes: null });
    assert.ifError(r.error);
    assert.deepStrictEqual(Object.keys(r.data.scheduleOverrides), ['2026-12-24']);
    assert.ok(validateShift({ name: 'G', horaEntrada: '09:00', horaSalida: '18:00', scheduleMartes: { horaEntrada: '99:00' } }).error);
});

test('un horario especial de sábado activa el turno ese día y un día libre lo desactiva', () => {
    const base = shift({ name: 'G', horaEntrada: '09:00', horaSalida: '18:00' });
    const sat = new Date(2026, 9, 24, 10, 0); // sábado
    const wed = new Date(2026, 9, 21, 10, 0);
    assert.strictEqual(isShiftActiveOn(base, sat), false);
    assert.strictEqual(isShiftActiveOn({ ...base, scheduleOverrides: { scheduleSabado: { horaEntrada: '10:00', horaSalida: '14:00' } } }, sat), true);
    assert.strictEqual(isShiftActiveOn({ ...base, scheduleOverrides: { scheduleMiercoles: { dayOff: true } } }, wed), false);
});

test('la excepción del viernes se usa para juzgar la tarde/anticipada de ese día', () => {
    const s = shift({ name: 'G', horaEntrada: '09:00', horaSalida: '18:00', scheduleOverrides: { scheduleViernes: { horaEntrada: '08:00', horaSalida: '15:00' } } });
    // viernes 23: entra 09:00 (el viernes toca 08:00 -> tarde) y sale 15:00
    const [fri] = groupFichajesByDay([f('e', 'ENTRADA', at(9, 0, 23)), f('s', 'SALIDA', at(15, 0, 23))], [s], null);
    assert.strictEqual(fri.isLate, true);
    assert.strictEqual(fri.isEarlyDeparture, false);
    // El mismo horario un miércoles (09:00-18:00) no es tarde
    const [wed] = groupFichajesByDay([f('e2', 'ENTRADA', at(9, 0, 21)), f('s2', 'SALIDA', at(18, 0, 21))], [s], null);
    assert.strictEqual(wed.isLate, false);
});

// ── Descanso mínimo entre jornadas (ET 34.3) ──
const { findShortRests } = require('../src/utils/fichajeUtils');

test('findShortRests: avisa de menos de 12 h entre la salida de un día y la entrada del siguiente', () => {
    const list = [
        f('a', 'ENTRADA', at(14, 0, 19)), f('b', 'SALIDA', at(23, 0, 19)),   // sale a las 23:00
        f('c', 'ENTRADA', at(8, 0, 20)), f('d', 'SALIDA', at(16, 0, 20)),    // entra a las 08:00: solo 9 h
        f('e', 'ENTRADA', at(9, 0, 21)), f('g', 'SALIDA', at(17, 0, 21)),    // 17 h de descanso: bien
    ];
    const rests = findShortRests(list);
    assert.deepStrictEqual([...rests.keys()], ['2026-10-20']);
    assert.strictEqual(rests.get('2026-10-20'), 9);
});

test('findShortRests: la pausa de la comida y el turno de noche correcto no se marcan', () => {
    assert.strictEqual(findShortRests([
        f('a', 'ENTRADA', at(9, 0)), f('b', 'SALIDA', at(14, 0)), f('c', 'ENTRADA', at(15, 0)), f('d', 'SALIDA', at(18, 0)),
    ]).size, 0);
    assert.strictEqual(findShortRests([
        f('a', 'ENTRADA', at(22, 0, 19)), f('b', 'SALIDA', at(6, 0, 20)), f('c', 'ENTRADA', at(22, 0, 20)),
    ]).size, 0);
});

// ── Pausa de 15 min (ET 34.4) y horas previstas ──
const { longestStretchHours, scheduledHours } = require('../src/utils/fichajeUtils');

test('longestStretchHours: una pausa de 15 min o más corta el tramo; una menor no', () => {
    assert.strictEqual(longestStretchHours([f('a', 'ENTRADA', at(8, 0)), f('b', 'SALIDA', at(16, 0))]), 8);
    // pausa de 30 min: tramos de 4 h y 4 h
    assert.strictEqual(longestStretchHours([f('a', 'ENTRADA', at(8, 0)), f('b', 'SALIDA', at(12, 0)), f('c', 'ENTRADA', at(12, 30)), f('d', 'SALIDA', at(16, 30))]), 4);
    // pausa de 5 min: sigue siendo un tramo de 8 h 5 min... (8:00-16:05)
    assert.strictEqual(longestStretchHours([f('a', 'ENTRADA', at(8, 0)), f('b', 'SALIDA', at(12, 0)), f('c', 'ENTRADA', at(12, 5)), f('d', 'SALIDA', at(16, 5))]), 8.08);
    assert.strictEqual(longestStretchHours([f('a', 'ENTRADA', at(8, 0))]), 0);
});

test('scheduledHours: continuo, partido, noche y flexible', () => {
    assert.strictEqual(scheduledHours({ horaEntrada: '09:00', horaSalida: '18:00' }), 9);
    assert.strictEqual(scheduledHours({ horaEntrada: '09:00', horaSalidaMañana: '14:00', horaEntradaTarde: '16:00', horaSalida: '19:00' }), 8);
    assert.strictEqual(scheduledHours({ horaEntrada: '22:00', horaSalida: '06:00' }), 8);
    assert.strictEqual(scheduledHours({ horaEntrada: '09:00', horaSalida: '18:00', flexibleSchedule: true }), null);
    assert.strictEqual(scheduledHours(null), null);
});
