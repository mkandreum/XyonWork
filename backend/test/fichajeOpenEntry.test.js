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
