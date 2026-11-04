/**
 * Acceso de soporte de Xyon Platforms: solo cuando la empresa lo pide.
 *
 * - Xyon no tiene cuenta propia en la instancia. Un admin de la empresa activa un acceso temporal
 *   (1–72 h, con motivo) y obtiene un código de un solo uso que se lo pasa a Xyon.
 * - El personal de Xyon entra desde XyonWorkMonitor (Aplicaciones → Soporte), que abre
 *   https://<empresa>/soporte#c=<código>. Se canjea por una sesión de la cuenta técnica de soporte.
 * - Cada petición de esa sesión queda en el registro de auditoría y la empresa la ve en
 *   Configuración → Soporte. Al caducar o al revocarla, la sesión deja de valer al instante.
 * - La cuenta técnica está dada de baja (active=false, deletedAt): no aparece en listados, no
 *   cuenta para el plan ni recibe avisos, y no puede iniciar sesión con contraseña.
 *
 * Estado en GlobalSettings["supportAccess"]: { until, codeHash, used, grantedBy, grantedAt, reason }.
 */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');

const KEY = 'supportAccess';
const SUPPORT_EMAIL = 'soporte@xyonplatforms.support';
const MAX_HOURS = 72;

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

/** Código legible para dictarlo: XYON-XXXX-XXXX-XXXX (sin 0/O/1/I), ~60 bits. */
const newCode = () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.randomBytes(12);
    const chars = [...bytes].map(b => alphabet[b % alphabet.length]).join('');
    return `XYON-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
};
const normalizeCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function getState(db = prisma) {
    const row = await db.globalSettings.findUnique({ where: { key: KEY } });
    if (!row?.value) return null;
    try { return JSON.parse(row.value); } catch { return null; }
}

const saveState = (state, db = prisma) => {
    const value = JSON.stringify(state);
    return db.globalSettings.upsert({ where: { key: KEY }, update: { value }, create: { key: KEY, value } });
};

const isActive = (state, now = Date.now()) => !!state && new Date(state.until).getTime() > now;

/** La cuenta técnica de soporte (se crea la primera vez, siempre dada de baja). */
async function supportUser(db = prisma) {
    const existing = await db.user.findUnique({ where: { email: SUPPORT_EMAIL } });
    if (existing) return existing;
    return db.user.create({
        data: {
            email: SUPPORT_EMAIL,
            name: 'Soporte Xyon Platforms',
            // Contraseña aleatoria que nadie conoce: solo se entra con un código de la empresa
            password: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12),
            role: 'ADMIN',
            department: 'Xyon Platforms',
            position: 'Soporte técnico',
            active: false,
            deletedAt: new Date(),
        },
    });
}

const isSupportEmail = (email) => String(email || '').toLowerCase() === SUPPORT_EMAIL;

/** Cierra cualquier sesión de soporte abierta. */
const revokeSessions = async (db = prisma) => {
    const u = await db.user.findUnique({ where: { email: SUPPORT_EMAIL }, select: { id: true } });
    if (u) await db.user.update({ where: { id: u.id }, data: { tokenVersion: { increment: 1 } } });
};

/** Activa el acceso: devuelve el código (solo se muestra una vez). */
async function grant({ adminId, hours, reason }, db = prisma) {
    const h = Math.min(MAX_HOURS, Math.max(1, Math.round(Number(hours) || 24)));
    const code = newCode();
    await supportUser(db);
    await revokeSessions(db); // un código nuevo anula sesiones de accesos anteriores
    const now = new Date();
    const state = {
        until: new Date(now.getTime() + h * 3600 * 1000).toISOString(),
        codeHash: sha256(normalizeCode(code)),
        used: false,
        grantedBy: adminId,
        grantedAt: now.toISOString(),
        reason: String(reason || '').trim().slice(0, 300),
    };
    await saveState(state, db);
    return { code, until: state.until, hours: h };
}

async function revoke({ adminId }, db = prisma) {
    const state = await getState(db);
    if (state) await saveState({ ...state, until: new Date().toISOString(), codeHash: null, revokedBy: adminId, revokedAt: new Date().toISOString() }, db);
    await revokeSessions(db);
    return !!state;
}

/** Canjea el código (un solo uso). Devuelve la cuenta de soporte o null. */
async function redeem(code, db = prisma) {
    const row = await db.globalSettings.findUnique({ where: { key: KEY } });
    let state = null;
    try { state = row?.value ? JSON.parse(row.value) : null; } catch { /* estado ilegible: no hay acceso */ }
    if (!isActive(state) || !state.codeHash || state.used) return null;
    const given = Buffer.from(sha256(normalizeCode(code)), 'hex');
    const expected = Buffer.from(state.codeHash, 'hex');
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
    // Compare-and-swap sobre el valor leído: dos canjes simultáneos del mismo código no pueden ganar los dos
    const claimed = await db.globalSettings.updateMany({
        where: { key: KEY, value: row.value },
        data: { value: JSON.stringify({ ...state, used: true, usedAt: new Date().toISOString() }) },
    });
    if (claimed.count !== 1) return null;
    return supportUser(db);
}

/**
 * Lo que el soporte nunca puede hacer, aunque la empresa le haya dado acceso (la cuenta técnica es ADMIN):
 * tocar el propio acceso de soporte, exportar datos, cambiar credenciales/MFA, y todo lo que dejaría
 * acceso permanente tras caducar el código: crear o modificar usuarios, códigos de invitación y ajustes.
 */
const BLOCKED_ALWAYS = [/^\/admin\/support-access/, /^\/admin\/export/, /^\/auth\/mfa\//, /^\/users\/change-password$/, /^\/users\/me\/export$/];
// Lista de permitidos: el soporte solo consulta. Las unicas escrituras son cerrar sesion y marcar avisos
// como leidos. Cualquier otra (fichajes, ausencias, ajustes, plantillas, horarios...) queda bloqueada.
const ALLOWED_WRITES = [/^\/auth\/logout$/, /^\/notifications(\/|$)/];
const isBlockedForSupport = (method, path) => {
    if (BLOCKED_ALWAYS.some(re => re.test(path))) return true;
    if (['GET', 'HEAD', 'OPTIONS'].includes(String(method).toUpperCase())) return false;
    return !ALLOWED_WRITES.some(re => re.test(path));
};

module.exports = { isBlockedForSupport, KEY, SUPPORT_EMAIL, MAX_HOURS, getState, isActive, isSupportEmail, supportUser, grant, revoke, redeem, newCode, normalizeCode };
