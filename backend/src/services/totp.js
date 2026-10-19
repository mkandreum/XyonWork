/**
 * TOTP (RFC 6238: HMAC-SHA1, 30 s, 6 dígitos), compatible con Google Authenticator,
 * Microsoft Authenticator, 1Password, Bitwarden… Sin dependencias externas.
 */
const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const DIGITS = 6;

const base32Encode = (buf) => {
    let bits = 0, value = 0, out = '';
    for (const byte of buf) {
        value = (value << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            out += ALPHABET[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
    return out;
};

const base32Decode = (str) => {
    const clean = String(str).toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = 0, value = 0;
    const out = [];
    for (const ch of clean) {
        value = (value << 5) | ALPHABET.indexOf(ch);
        bits += 5;
        if (bits >= 8) {
            out.push((value >>> (bits - 8)) & 255);
            bits -= 8;
        }
    }
    return Buffer.from(out);
};

/** Secreto aleatorio de 160 bits en base32. */
const generateSecret = () => base32Encode(crypto.randomBytes(20));

const codeAt = (secret, step) => {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step));
    const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(counter).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const bin = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
    return String(bin % 10 ** DIGITS).padStart(DIGITS, '0');
};

const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

/**
 * Comprueba un código con ±1 paso de margen (reloj del móvil desajustado).
 * @param {number|null} lastStep - último paso aceptado: impide reutilizar un código (replay)
 * @returns {number|null} paso aceptado o null
 */
const verify = (secret, code, lastStep = null, now = Date.now()) => {
    const clean = String(code || '').replace(/\s/g, '');
    if (!/^\d{6}$/.test(clean)) return null;
    const step = currentStep(now);
    for (const s of [step - 1, step, step + 1]) {
        if (lastStep != null && s <= lastStep) continue;
        const expected = codeAt(secret, s);
        if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(clean))) return s;
    }
    return null;
};

const otpauthUri = (issuer, account, secret) =>
    `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;

module.exports = { generateSecret, verify, otpauthUri, codeAt, currentStep, base32Encode, base32Decode };
