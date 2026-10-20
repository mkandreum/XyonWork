const test = require('node:test');
const assert = require('node:assert');
const { isOpenEntry } = require('../src/utils/fichajeUtils');

const at = (iso) => new Date(iso);
const entrada = (iso) => ({ tipo: 'ENTRADA', timestamp: at(iso) });

test('sin fichajes o con una salida no hay jornada abierta', () => {
    assert.strictEqual(isOpenEntry(null, at('2026-10-20T10:00:00')), false);
    assert.strictEqual(isOpenEntry({ tipo: 'SALIDA', timestamp: at('2026-10-20T08:00:00') }, at('2026-10-20T10:00:00')), false);
});

test('entrada del mismo día sigue abierta aunque pasen más de 16 h', () => {
    assert.strictEqual(isOpenEntry(entrada('2026-10-20T00:10:00'), at('2026-10-20T23:50:00')), true);
});

test('turno de noche: la entrada de ayer sigue abierta tras medianoche', () => {
    assert.strictEqual(isOpenEntry(entrada('2026-10-19T22:00:00'), at('2026-10-20T02:00:00')), true);
});

test('entrada de ayer demasiado antigua es una salida olvidada', () => {
    assert.strictEqual(isOpenEntry(entrada('2026-10-19T08:00:00'), at('2026-10-20T09:00:00')), false);
});

// ── Turnos de noche: el reparto por dias y el "dia completo" ──
const { pairSessionsAcrossDays, groupFichajesByDay, calculateWorkedHours } = require('../src/utils/fichajeUtils');

const local = (d, h, m = 0) => new Date(2026, 9, d, h, m, 0);
const fich = (id, tipo, date) => ({ id, tipo, timestamp: date.toISOString() });

test('un turno de noche reparte las horas entre los dos dias', () => {
    const { minutesByDay, crossIn, crossOut } = pairSessionsAcrossDays([
        fich('a', 'ENTRADA', local(19, 22, 0)),
        fich('b', 'SALIDA', local(20, 6, 0)),
    ]);
    assert.strictEqual(minutesByDay.get('2026-10-19'), 120);
    assert.strictEqual(minutesByDay.get('2026-10-20'), 360);
    assert.ok(crossOut.has('2026-10-19'));
    assert.ok(crossIn.has('2026-10-20'));
});

test('groupFichajesByDay: ambos dias del turno de noche salen completos y sin incidencias', () => {
    const days = groupFichajesByDay([
        fich('a', 'ENTRADA', local(19, 22, 0)),
        fich('b', 'SALIDA', local(20, 6, 0)),
    ], [], null);
    const d19 = days.find(d => d.date === '2026-10-19');
    const d20 = days.find(d => d.date === '2026-10-20');
    assert.strictEqual(d19.horasTrabajadas, 2);
    assert.strictEqual(d20.horasTrabajadas, 6);
    assert.strictEqual(d19.isComplete, true);
    assert.strictEqual(d20.isComplete, true);
    assert.strictEqual(d19.isLate || d20.isLate || d19.isEarlyDeparture || d20.isEarlyDeparture, false);
});

test('una entrada olvidada de hace dias no se empareja con una salida lejana', () => {
    const { minutesByDay } = pairSessionsAcrossDays([
        fich('a', 'ENTRADA', local(14, 8, 0)),
        fich('b', 'SALIDA', local(16, 18, 0)),
    ]);
    assert.strictEqual(minutesByDay.size, 0);
});

test('un dia normal mantiene sus horas y una salida suelta no rompe el emparejado', () => {
    const days = groupFichajesByDay([
        fich('a', 'ENTRADA', local(20, 7, 0)),
        fich('b', 'SALIDA', local(20, 15, 0)),
        fich('c', 'ENTRADA', local(20, 16, 0)),
        fich('d', 'SALIDA', local(20, 18, 0)),
    ], [], null);
    assert.strictEqual(days[0].horasTrabajadas, 10);
    assert.strictEqual(calculateWorkedHours([fich('x', 'SALIDA', local(20, 6, 0)), fich('y', 'ENTRADA', local(20, 7, 0)), fich('z', 'SALIDA', local(20, 9, 0))]), 2);
});
