const test = require('node:test');
const assert = require('node:assert');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret-test-secret-123';

const calls = { fichajes: [], history: [], deleted: [], created: [] };
const prismaMock = {
    fichaje: {
        findMany: async () => calls.fichajes,
        count: async () => calls.fichajes.length,
    },
    fichajeHistory: {
        findMany: async ({ where }) => calls.history.filter(h => where.operation.in.includes(h.operation)),
    },
};
const p = require.resolve('../src/lib/prisma');
require.cache[p] = { id: p, filename: p, loaded: true, exports: prismaMock };

const { cutoffDate, retentionYears } = require('../src/services/retentionService');
const { verifyIntegrity, fichajeHash } = require('../src/services/fichajeTrace');

test('el plazo de conservación nunca baja de 4 años', () => {
    process.env.FICHAJE_RETENTION_YEARS = '2';
    assert.strictEqual(retentionYears(), 4);
    process.env.FICHAJE_RETENTION_YEARS = '6';
    assert.strictEqual(retentionYears(), 6);
    delete process.env.FICHAJE_RETENTION_YEARS;
    const c = cutoffDate(new Date(2026, 9, 21));
    assert.deepStrictEqual([c.getFullYear(), c.getMonth(), c.getDate()], [2022, 9, 21]);
});

test('la verificación de integridad acepta el hueco que deja una purga por vencimiento', async () => {
    const mk = (id, prev) => {
        const f = { id, userId: 'u', tipo: 'ENTRADA', createdAt: new Date(2026, 0, 1, 9, Number(id.slice(1))), prevHash: prev };
        f.hash = fichajeHash(prev, f);
        return f;
    };
    const old1 = mk('f1', null);
    const old2 = mk('f2', old1.hash);   // ambos se purgan
    const keep = mk('f3', old2.hash);    // el más antiguo que se conserva apunta al purgado
    calls.fichajes = [keep];
    calls.history = [
        { operation: 'PURGE', fichajeId: 'f1', userId: 'u', oldData: { hash: old1.hash, prevHash: null } },
        { operation: 'PURGE', fichajeId: 'f2', userId: 'u', oldData: { hash: old2.hash, prevHash: old1.hash } },
    ];
    const ok = await verifyIntegrity();
    assert.strictEqual(ok.ok, true, JSON.stringify(ok.problems));
    // Sin las marcas, el mismo hueco es una alteración sin rastro
    calls.history = [];
    const bad = await verifyIntegrity();
    assert.strictEqual(bad.ok, false);
});
