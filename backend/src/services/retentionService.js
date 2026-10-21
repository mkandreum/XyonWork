/**
 * Conservación del registro de jornada: 4 años (ET art. 34.9). Pasado ese plazo los datos ya no
 * tienen base jurídica y se eliminan (RGPD art. 5.1.e).
 *
 *  - Desactivada por defecto: con RETENTION_PURGE_ENABLED=true borra; si no, solo informa cada día
 *    cuántos fichajes han vencido (ensayo en seco).
 *  - Plazo: FICHAJE_RETENTION_YEARS (mínimo 4).
 *  - La cadena de hashes no se rompe: de cada fichaje purgado queda en FichajeHistory solo una marca
 *    PURGE con sus hashes (sin tipo ni hora) para que la verificación de integridad siga explicando
 *    el hueco, y se borra el resto de su historial (que sí contenía datos).
 */
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { traceContext } = require('./fichajeTrace');
const { logAudit } = require('./auditService');

const MIN_YEARS = 4;
const BATCH = 500;

const retentionYears = () => Math.max(MIN_YEARS, parseInt(process.env.FICHAJE_RETENTION_YEARS || String(MIN_YEARS), 10) || MIN_YEARS);

/** Fecha límite: lo anterior a ella ha superado el plazo. */
function cutoffDate(now = new Date(), years = retentionYears()) {
    return new Date(now.getFullYear() - years, now.getMonth(), now.getDate());
}

async function purgeExpiredFichajes({ now = new Date(), dryRun = process.env.RETENTION_PURGE_ENABLED !== 'true' } = {}) {
    const cutoff = cutoffDate(now);
    const expired = await prisma.fichaje.count({ where: { timestamp: { lt: cutoff } } });
    if (dryRun || expired === 0) return { cutoff, expired, purged: 0, dryRun };

    let purged = 0;
    for (;;) {
        const batch = await prisma.fichaje.findMany({
            where: { timestamp: { lt: cutoff } },
            select: { id: true, userId: true, hash: true, prevHash: true },
            take: BATCH,
        });
        if (batch.length === 0) break;
        const ids = batch.map(f => f.id);
        await prisma.$transaction(async (tx) => {
            // Mismo permiso que usa la purga del registro de auditoría sobre tablas append-only
            await tx.$executeRawUnsafe(`SELECT set_config('xyon.audit_purge', 'on', true)`);
            await traceContext(tx, 'system', `Purga por vencimiento del plazo legal de conservación (${retentionYears()} años)`);
            await tx.lateArrivalNotification.deleteMany({ where: { fichajeId: { in: ids } } });
            await tx.fichaje.deleteMany({ where: { id: { in: ids } } });
            // Fuera su historial (contenía hora y tipo) y se deja solo la marca con los hashes
            await tx.fichajeHistory.deleteMany({ where: { fichajeId: { in: ids } } });
            await tx.fichajeHistory.createMany({
                data: batch.map(f => ({
                    id: crypto.randomUUID(), fichajeId: f.id, userId: f.userId, operation: 'PURGE',
                    oldData: { hash: f.hash, prevHash: f.prevHash }, reason: 'Purga por vencimiento del plazo de conservación',
                })),
            });
        });
        purged += batch.length;
    }
    await logAudit(null, 'RETENTION_PURGE', 'FICHAJE', 'bulk', { purged, cutoff: cutoff.toISOString(), years: retentionYears() });
    return { cutoff, expired, purged, dryRun: false };
}

module.exports = { purgeExpiredFichajes, cutoffDate, retentionYears, MIN_YEARS };
