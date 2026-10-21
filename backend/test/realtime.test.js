const test = require('node:test');
const assert = require('node:assert');
const realtime = require('../src/services/realtime');

const fakeRes = () => {
    const handlers = {};
    return { written: [], ended: false, write(c) { this.written.push(c); return true; }, end() { this.ended = true; }, on(e, f) { handlers[e] = f; }, emit(e) { handlers[e] && handlers[e](); } };
};

test('publish llega a las conexiones abiertas del usuario y a nadie más', () => {
    const a1 = fakeRes(), a2 = fakeRes(), b = fakeRes();
    realtime.subscribe('a', a1); realtime.subscribe('a', a2); realtime.subscribe('b', b);
    assert.strictEqual(realtime.publish('a', 'notification', { title: 'Hola' }, 'n1'), 2);
    assert.match(a1.written.join(''), /id: n1\nevent: notification\ndata: {"title":"Hola"}\n\n/);
    assert.strictEqual(b.written.length, 0);
    assert.strictEqual(realtime.publish('nadie', 'notification', {}), 0);
    realtime.closeAll();
    assert.ok(a1.ended && b.ended);
});

test('al cerrarse la conexión deja de recibir y se libera', () => {
    const r = fakeRes();
    realtime.subscribe('c', r);
    assert.strictEqual(realtime.connectionCount('c'), 1);
    r.emit('close');
    assert.strictEqual(realtime.connectionCount('c'), 0);
    assert.strictEqual(realtime.publish('c', 'notification', {}), 0);
});

test('máximo de conexiones por usuario: se cierra la más antigua', () => {
    const list = Array.from({ length: realtime.MAX_PER_USER + 1 }, fakeRes);
    list.forEach(r => realtime.subscribe('d', r));
    assert.strictEqual(realtime.connectionCount('d'), realtime.MAX_PER_USER);
    assert.ok(list[0].ended);
    realtime.closeAll();
});

test('la conexión caduca sola para obligar a autenticarse de nuevo', async () => {
    const r = fakeRes();
    realtime.subscribe('e', r, { maxAgeMs: 20, heartbeatMs: 5 });
    await new Promise(res => setTimeout(res, 60));
    assert.ok(r.ended);
    assert.ok(r.written.some(c => c === ': ping\n\n'));
    assert.strictEqual(realtime.connectionCount('e'), 0);
});
