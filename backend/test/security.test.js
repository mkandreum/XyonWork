// Pruebas unitarias sin base de datos: node --test (npm test)
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-0123456789abcdefghijklmnop';
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || crypto.randomBytes(32).toString('base64');

const totp = require('../src/services/totp');
const fileVault = require('../src/services/fileVault');
const session = require('../src/services/session');
const { fichajeHash } = require('../src/services/fichajeTrace');
const { localDateKey } = require('../src/utils/fichajeUtils');

test('TOTP matches RFC 6238 test vectors (SHA1, 6 digits)', () => {
    const secret = totp.base32Encode(Buffer.from('12345678901234567890'));
    assert.strictEqual(totp.codeAt(secret, Math.floor(59 / 30)), '287082');
    assert.strictEqual(totp.codeAt(secret, Math.floor(1111111109 / 30)), '081804');
    assert.strictEqual(totp.codeAt(secret, Math.floor(1234567890 / 30)), '005924');
});

test('TOTP accepts ±1 step and rejects replay', () => {
    const s = totp.generateSecret();
    const now = Date.now();
    const step = totp.verify(s, totp.codeAt(s, totp.currentStep(now)), null, now);
    assert.notStrictEqual(step, null);
    assert.strictEqual(totp.verify(s, totp.codeAt(s, totp.currentStep(now)), step, now), null);
    assert.notStrictEqual(totp.verify(s, totp.codeAt(s, totp.currentStep(now) - 1), null, now), null);
    assert.strictEqual(totp.verify(s, totp.codeAt(s, totp.currentStep(now) - 3), null, now), null);
    assert.strictEqual(totp.verify(s, 'abcdef', null, now), null);
});

test('fileVault encrypts with header and round-trips', () => {
    const plain = Buffer.from('%PDF-1.4 nómina de prueba');
    const enc = fileVault.encryptBuffer(plain);
    assert.ok(fileVault.isEncryptedBuffer(enc));
    assert.ok(!enc.includes(Buffer.from('nómina')));
    assert.deepStrictEqual(fileVault.decryptBuffer(enc).plain, plain);
    assert.strictEqual(fileVault.decryptBuffer(plain).keyName, null, 'legacy plaintext is returned as-is');
});

test('fileVault detects tampering', () => {
    const enc = fileVault.encryptBuffer(Buffer.from('dato sensible'));
    enc[enc.length - 1] ^= 1;
    assert.throws(() => fileVault.decryptBuffer(enc));
});

test('publicUser never exposes secrets', () => {
    const out = session.publicUser({ id: '1', email: 'a@b.c', password: 'h', resetToken: 'x', tokenVersion: 3, mfaSecret: 's', mfaPendingSecret: 'p', mfaRecoveryCodes: '[]', mfaLastStep: 1, mfaEnabled: true });
    for (const k of ['password', 'resetToken', 'tokenVersion', 'mfaSecret', 'mfaPendingSecret', 'mfaRecoveryCodes', 'mfaLastStep']) assert.ok(!(k in out), k);
    assert.strictEqual(out.mfaEnabled, true);
});

test('MFA challenge token is not a session token', () => {
    const jwt = require('jsonwebtoken');
    const t = session.signMfaChallenge({ id: 'u1', tokenVersion: 0 });
    assert.ok(session.verifyMfaChallenge(t));
    assert.throws(() => jwt.verify(t, process.env.JWT_SECRET, { algorithms: ['HS256'] }));
});

test('fichaje hash chain matches the SQL definition', () => {
    const f = { id: 'f1', userId: 'u1', tipo: 'ENTRADA', createdAt: new Date('2026-10-20T07:00:00.123Z') };
    const expected = crypto.createHash('sha256').update('|f1|u1|ENTRADA|1792479600123').digest('hex');
    assert.strictEqual(fichajeHash(null, f), expected);
    assert.notStrictEqual(fichajeHash('abc', f), expected);
});

test('day keys use local time, not UTC', () => {
    const d = new Date(2026, 9, 20, 0, 30); // 00:30 local
    assert.strictEqual(localDateKey(d), '2026-10-20');
});

// ── IP de confianza y límite de MFA ──
test('getRealIp ignora cabeceras falsificables cuando hay TRUSTED_IP_HEADER', () => {
    const { execFileSync } = require('node:child_process');
    const out = execFileSync(process.execPath, ['-e', `
        const { getRealIp } = require('./src/utils/requestInfo');
        const req = { headers: { 'cf-connecting-ip': '9.9.9.9', 'x-forwarded-for': '6.6.6.6', 'x-real-ip': '7.7.7.7' }, ip: '10.0.0.1' };
        console.log(getRealIp(req));
        console.log(getRealIp({ headers: { 'x-forwarded-for': '6.6.6.6' }, ip: '10.0.0.1' }));
    `], { cwd: require('node:path').join(__dirname, '..'), env: { ...process.env, TRUSTED_IP_HEADER: 'X-Real-IP', NODE_ENV: 'test' } }).toString().trim().split('\n');
    assert.strictEqual(out[0], '7.7.7.7');
    assert.strictEqual(out[1], '10.0.0.1');
});

// ── Emails sin distinguir mayúsculas y códigos de recuperación ──
test('normalizeEmail recorta y pasa a minúsculas', () => {
    const { normalizeEmail } = require('../src/utils/emailUtils');
    assert.strictEqual(normalizeEmail('  Ana@Empresa.ES '), 'ana@empresa.es');
    assert.strictEqual(normalizeEmail(undefined), '');
});
