/**
 * Cifrado de campos sensibles en la base de datos (art. 32 RGPD), transparente para el resto del código.
 *
 * Una extensión de Prisma cifra al escribir y descifra al leer, así que un volcado de la base de
 * datos o una copia de seguridad no muestra estos datos en claro. La clave es la de la instancia
 * (ENCRYPTION_KEY): sin ella no se pueden leer. Los valores antiguos en claro se siguen leyendo y
 * [encryptExisting] los cifra al arrancar.
 *
 * Qué no se cifra, y por qué: email (hace falta para iniciar sesión), nombre, departamento y las
 * horas de los fichajes (el servidor busca, ordena y calcula con ellos; la empresa e Inspección
 * deben poder consultarlos). La ubicación de los fichajes se borra a los GEO_RETENTION_DAYS.
 */
const { encrypt, decrypt } = require('../utils/encryptionUtils');

const PREFIX = 'enc1:';

/** Texto libre o personal que no se usa para buscar ni ordenar. */
const FIELDS = {
    User: ['phone', 'address', 'emergencyContact'],
    LateArrivalNotification: ['justificacionTexto'],
    FichajeAdjustment: ['reason', 'rejectionReason'],
    ScheduleOverride: ['note'],
};
// Payroll.amount es numérico: se guarda cifrado en "amountEnc" y la columna "amount" queda a 0
const PAYROLL = 'Payroll';

const isEnc = (v) => typeof v === 'string' && v.startsWith(PREFIX);
const enc = (v) => (typeof v === 'string' && v !== '' && !isEnc(v) ? PREFIX + encrypt(v) : v);

const dec = (v) => {
    try {
        return decrypt(v.slice(PREFIX.length));
    } catch (e) {
        // Clave distinta a la usada al cifrar: mejor un hueco que tumbar la petición
        console.error('[fieldCrypto] no se pudo descifrar un campo:', e.message);
        return null;
    }
};

/** Cifra los campos del modelo dentro de un objeto "data" (también { set: valor }). */
function encryptData(model, data) {
    if (!data || typeof data !== 'object') return data;
    if (Array.isArray(data)) return data.map(d => encryptData(model, d));
    const out = { ...data };
    for (const f of FIELDS[model] || []) {
        if (!(f in out)) continue;
        const v = out[f];
        out[f] = v && typeof v === 'object' && 'set' in v ? { ...v, set: enc(v.set) } : enc(v);
    }
    if (model === PAYROLL && 'amount' in out) {
        const raw = out.amount && typeof out.amount === 'object' && 'set' in out.amount ? out.amount.set : out.amount;
        if (typeof raw === 'number' && Number.isFinite(raw)) {
            out.amountEnc = enc(String(raw));
            out.amount = 0;
        }
    }
    return out;
}

/** Descifra en profundidad (incluye relaciones anidadas con include/select). */
function decryptDeep(value) {
    if (Array.isArray(value)) return value.map(decryptDeep);
    if (!value || typeof value !== 'object' || value instanceof Date || Buffer.isBuffer(value)) {
        return isEnc(value) ? dec(value) : value;
    }
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return value; // Decimal, etc.
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = decryptDeep(v);
    if ('amountEnc' in out) {
        if (typeof out.amountEnc === 'string') {
            const n = Number(out.amountEnc);
            if (Number.isFinite(n)) out.amount = n;
        }
        delete out.amountEnc;
    }
    return out;
}

const WRITE_OPS = new Set(['create', 'createMany', 'createManyAndReturn', 'update', 'updateMany', 'updateManyAndReturn']);

const extension = {
    name: 'fieldCrypto',
    query: {
        $allModels: {
            async $allOperations({ model, operation, args, query }) {
                const a = { ...args };
                if (FIELDS[model] || model === PAYROLL) {
                    if (WRITE_OPS.has(operation)) a.data = encryptData(model, a.data);
                    if (operation === 'upsert') {
                        a.create = encryptData(model, a.create);
                        a.update = encryptData(model, a.update);
                    }
                    // Si se pide solo el importe, traer también su versión cifrada
                    if (model === PAYROLL && a.select && a.select.amount) a.select = { ...a.select, amountEnc: true };
                }
                // Todas las consultas: una relación incluida (p. ej. include: { user: true }) también se descifra
                return decryptDeep(await query(a));
            },
        },
    },
};

/** Cliente con cifrado de campos. */
const wrap = (base) => base.$extends(extension);

/**
 * Cifra lo que siga en claro (datos anteriores a esta versión). Idempotente; se llama al arrancar.
 * @param {object} prisma - cliente ya extendido (cifra al escribir)
 */
async function encryptExisting(prisma) {
    const delegate = (m) => prisma[m.charAt(0).toLowerCase() + m.slice(1)];
    let total = 0;
    for (const [model, fields] of Object.entries(FIELDS)) {
        for (const f of fields) {
            const rows = await delegate(model).findMany({
                where: { [f]: { not: null }, NOT: { [f]: { startsWith: PREFIX } } },
                select: { id: true, [f]: true },
            });
            for (const r of rows) {
                if (r[f] == null || r[f] === '') continue;
                await delegate(model).update({ where: { id: r.id }, data: { [f]: r[f] } });
                total++;
            }
        }
    }
    const payrolls = await prisma.payroll.findMany({ where: { amountEnc: null }, select: { id: true, amount: true } });
    for (const p of payrolls) {
        await prisma.payroll.update({ where: { id: p.id }, data: { amount: p.amount } });
        total++;
    }
    return total;
}

module.exports = { PREFIX, FIELDS, encryptData, decryptDeep, extension, wrap, encryptExisting, isEnc };
