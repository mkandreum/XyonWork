/**
 * Registro de jornada: trazabilidad e integridad (migrations/007_fichaje_traceability.sql).
 *
 * - traceContext(tx, actorId, reason): dentro de una transacción, indica al trigger quién cambia o
 *   borra un fichaje y por qué; queda en FichajeHistory.
 * - verifyIntegrity(): recorre la cadena de hashes de cada empleado. Un hueco con su borrado en el
 *   historial es un borrado trazado; sin él, un borrado o alteración no registrada.
 */
const crypto = require('crypto');
const prisma = require('../lib/prisma');

const traceContext = (tx, actorId, reason) =>
    tx.$executeRawUnsafe(
        `SELECT set_config('xyon.actor', $1, true), set_config('xyon.reason', $2, true)`,
        String(actorId || ''), String(reason || '').slice(0, 500)
    );

// Mismo cálculo que la función SQL "fichaje_hash"
const fichajeHash = (prev, f) => crypto.createHash('sha256')
    .update(`${prev || ''}|${f.id}|${f.userId}|${f.tipo}|${new Date(f.createdAt).getTime()}`, 'utf8')
    .digest('hex');

/**
 * @param {{ userId?: string }} opts
 * @returns {{ users: number, records: number, ok: boolean, tracedDeletions: number, problems: Array }}
 */
const verifyIntegrity = async ({ userId } = {}) => {
    const rows = await prisma.fichaje.findMany({
        where: userId ? { userId } : undefined,
        select: { id: true, userId: true, tipo: true, createdAt: true, prevHash: true, hash: true },
        orderBy: [{ userId: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
    const deletions = await prisma.fichajeHistory.findMany({
        // PURGE: fichajes eliminados por vencimiento del plazo legal (services/retentionService.js)
        where: { operation: { in: ['DELETE', 'PURGE'] }, ...(userId ? { userId } : {}) },
        select: { fichajeId: true, userId: true, oldData: true, actorId: true, reason: true, changedAt: true },
    });
    const deletedByHash = new Map(deletions.filter(d => d.oldData && d.oldData.hash).map(d => [d.oldData.hash, d]));

    const problems = [];
    let tracedDeletions = 0;
    let users = 0;
    let prevRow = null;
    for (const f of rows) {
        if (!prevRow || prevRow.userId !== f.userId) { users++; prevRow = null; }
        if (f.hash !== fichajeHash(f.prevHash, f)) {
            problems.push({ userId: f.userId, fichajeId: f.id, problem: 'Hash no coincide: el registro se ha alterado fuera de la aplicación' });
        }
        const expectedPrev = prevRow ? prevRow.hash : null;
        if (f.prevHash !== expectedPrev) {
            // Hueco en la cadena: ¿lo explica un borrado registrado?
            let link = f.prevHash;
            let explained = false;
            while (link && deletedByHash.has(link)) {
                explained = true;
                tracedDeletions++;
                link = deletedByHash.get(link).oldData.prevHash || null;
                if (link === expectedPrev) break;
            }
            if (!explained || link !== expectedPrev) {
                problems.push({ userId: f.userId, fichajeId: f.id, problem: 'Falta un fichaje anterior sin borrado registrado' });
            }
        }
        prevRow = f;
    }
    return { users, records: rows.length, ok: problems.length === 0, tracedDeletions, problems: problems.slice(0, 100) };
};

module.exports = { traceContext, verifyIntegrity, fichajeHash };
