/**
 * Cuándo se toma la ubicación al fichar (art. 90 LOPDGDD, minimización art. 5.1.c RGPD).
 *
 * La decide la empresa por modalidad (oficina / teletrabajo) en tres niveles; el más concreto gana:
 *   usuario  >  departamento  >  valor general
 * Sin nada configurado no se toma nunca, salvo en oficina para un departamento que ya tenía
 * ubicación de oficina (geovalla) configurada: así se mantiene el comportamiento anterior.
 *
 * Se guarda en GlobalSettings["locationPolicy"] como JSON:
 *   { defaults: { office, remote }, departments: { [dept]: { office?, remote? } }, users: { [userId]: { office?, remote? } } }
 */
const prisma = require('../lib/prisma');

const KEY = 'locationPolicy';
const MAX_ENTRIES = 5000;

const bool = (v) => (typeof v === 'boolean' ? v : undefined);

/** Deja solo booleanos (o nada) en cada nivel; descarta claves raras. */
function normalize(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const level = (o) => {
        const out = {};
        if (o && typeof o === 'object') {
            if (bool(o.office) !== undefined) out.office = o.office;
            if (bool(o.remote) !== undefined) out.remote = o.remote;
        }
        return out;
    };
    const map = (o) => {
        const out = {};
        if (o && typeof o === 'object') {
            for (const [k, v] of Object.entries(o).slice(0, MAX_ENTRIES)) {
                if (typeof k !== 'string' || !k || k.length > 120) continue;
                const l = level(v);
                if (Object.keys(l).length) out[k] = l;
            }
        }
        return out;
    };
    const d = level(src.defaults);
    return {
        defaults: { office: d.office === true, remote: d.remote === true },
        departments: map(src.departments),
        users: map(src.users),
    };
}

async function getPolicy(db = prisma) {
    const row = await db.globalSettings.findUnique({ where: { key: KEY } });
    if (!row?.value) return normalize(null);
    try { return normalize(JSON.parse(row.value)); } catch { return normalize(null); }
}

async function savePolicy(policy, db = prisma) {
    const value = JSON.stringify(normalize(policy));
    await db.globalSettings.upsert({ where: { key: KEY }, update: { value }, create: { key: KEY, value } });
    return JSON.parse(value);
}

/**
 * Resultado para una persona: { office, remote } (true = se toma la ubicación al fichar en esa modalidad).
 * @param {boolean} hasGeofence - su departamento tiene ubicación de oficina configurada
 */
function resolve(policy, { userId, department, hasGeofence = false }) {
    const p = normalize(policy);
    const u = (userId && p.users[userId]) || {};
    const d = (department && p.departments[department]) || {};
    const pick = (mode, fallback) => (u[mode] !== undefined ? u[mode] : d[mode] !== undefined ? d[mode] : fallback);
    return {
        office: pick('office', hasGeofence || p.defaults.office),
        remote: pick('remote', p.defaults.remote),
    };
}

async function hasGeofence(department, db = prisma) {
    if (!department) return false;
    const row = await db.globalSettings.findUnique({ where: { key: `officeLocation_${department}` } });
    if (!row?.value) return false;
    try { return !!JSON.parse(row.value); } catch { return false; }
}

/** Política efectiva de un usuario (lee BD). */
async function forUser(userId, department, db = prisma) {
    const [policy, geo] = await Promise.all([getPolicy(db), hasGeofence(department, db)]);
    return resolve(policy, { userId, department, hasGeofence: geo });
}

/** Para el aviso de privacidad: si la empresa usa la ubicación en alguna modalidad. */
async function summary(db = prisma) {
    const policy = await getPolicy(db);
    const geo = await db.globalSettings.count({ where: { key: { startsWith: 'officeLocation_' } } });
    const any = (mode) => policy.defaults[mode] || Object.values(policy.departments).some(l => l[mode] === true)
        || Object.values(policy.users).some(l => l[mode] === true);
    return { office: any('office') || geo > 0, remote: any('remote') };
}

module.exports = { KEY, normalize, getPolicy, savePolicy, resolve, forUser, summary };
