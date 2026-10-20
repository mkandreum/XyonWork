/**
 * Export completo cifrado de la instancia (copia portable para migrar o restaurar en otro servidor).
 *
 * Formato .xyonbackup:
 *   "XYEXP1" (6) | sal scrypt (16) | IV (12) | datos AES-256-GCM | tag GCM (16)
 * Contenido descifrado: tar.gz con manifest.json, db.dump (pg_dump -Fc) y uploads/.
 * La clave sale de la frase del administrador con scrypt (N=2^15): sin la frase no se puede abrir.
 * Restaurar: node backend/scripts/restore-export.js (ver docs/compliance/06-backup-dr.md).
 *
 * Ojo: nóminas y justificantes van además cifrados con ENCRYPTION_KEY dentro del export; el nuevo
 * servidor necesita la misma clave (paquete de secretos).
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const MAGIC = Buffer.from('XYEXP1');
const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const UPLOADS_DIR = path.join(__dirname, '../../uploads');

const deriveKey = (passphrase, salt) => crypto.scryptSync(passphrase, salt, 32, SCRYPT);

/** URL para libpq sin parámetros propios de Prisma. */
const pgUrl = () => {
    const url = new URL(process.env.DATABASE_URL);
    for (const p of ['schema', 'connection_limit', 'pool_timeout', 'pgbouncer']) url.searchParams.delete(p);
    return url.toString();
};

/**
 * Escribe el export cifrado en `out` (stream escribible). Devuelve el manifest.
 * @param {string} passphrase
 * @param {import('stream').Writable} out
 */
const writeEncryptedExport = async (passphrase, out, meta = {}) => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'xyon-export-'));
    try {
        fs.chmodSync(work, 0o700);
        const dump = path.join(work, 'db.dump');
        execFileSync(process.env.PG_DUMP_BIN || 'pg_dump', ['--format=custom', '--no-owner', '--file', dump, pgUrl()], { stdio: ['ignore', 'ignore', 'pipe'] });
        let version = 'unknown';
        try { version = JSON.parse(fs.readFileSync(path.join(__dirname, '../../version.json'), 'utf8')).version || version; } catch (e) { /* */ }
        const manifest = {
            product: 'xyonempleados',
            format: 1,
            createdAt: new Date().toISOString(),
            appVersion: version,
            dumpBytes: fs.statSync(dump).size,
            dumpSha256: crypto.createHash('sha256').update(fs.readFileSync(dump)).digest('hex'),
            note: 'Nóminas y justificantes cifrados con ENCRYPTION_KEY: restaurar con la misma clave.',
            ...meta,
        };
        fs.writeFileSync(path.join(work, 'manifest.json'), JSON.stringify(manifest, null, 2));

        const salt = crypto.randomBytes(SALT_LEN);
        const iv = crypto.randomBytes(IV_LEN);
        const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(passphrase, salt), iv);
        out.write(Buffer.concat([MAGIC, salt, iv]));

        // tar.gz en streaming: manifest + dump + uploads (sin los dumps previos a migraciones)
        const args = ['-czf', '-', '-C', work, 'manifest.json', 'db.dump'];
        if (fs.existsSync(UPLOADS_DIR)) args.push('--exclude=uploads/backups', '-C', path.dirname(UPLOADS_DIR), path.basename(UPLOADS_DIR));
        const tar = spawn('tar', args, { stdio: ['ignore', 'pipe', 'pipe'] });
        let tarErr = '';
        tar.stderr.on('data', d => { tarErr += d; });

        await new Promise((resolve, reject) => {
            tar.stdout.on('data', chunk => {
                const enc = cipher.update(chunk);
                if (!out.write(enc)) { tar.stdout.pause(); out.once('drain', () => tar.stdout.resume()); }
            });
            tar.on('error', reject);
            tar.on('close', code => code === 0 ? resolve() : reject(new Error(`tar terminó con código ${code}: ${tarErr.slice(0, 300)}`)));
        });
        out.write(Buffer.concat([cipher.final(), cipher.getAuthTag()]));
        return manifest;
    } finally {
        fs.rmSync(work, { recursive: true, force: true });
    }
};

/**
 * Descifra un .xyonbackup a un .tar.gz (para restore-export.js). Lanza error si la frase es
 * incorrecta o el fichero está dañado (GCM verifica la integridad).
 */
const decryptExportFile = (file, passphrase, outFile) => {
    const fd = fs.openSync(file, 'r');
    try {
        const size = fs.fstatSync(fd).size;
        const head = Buffer.alloc(MAGIC.length + SALT_LEN + IV_LEN);
        fs.readSync(fd, head, 0, head.length, 0);
        if (!head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('No es un export de XyonEmpleados');
        const salt = head.subarray(MAGIC.length, MAGIC.length + SALT_LEN);
        const iv = head.subarray(MAGIC.length + SALT_LEN);
        const tag = Buffer.alloc(TAG_LEN);
        fs.readSync(fd, tag, 0, TAG_LEN, size - TAG_LEN);
        const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(passphrase, salt), iv);
        decipher.setAuthTag(tag);
        const outFd = fs.openSync(outFile, 'w', 0o600);
        try {
            const chunk = Buffer.alloc(1024 * 1024);
            let pos = head.length;
            const end = size - TAG_LEN;
            while (pos < end) {
                const n = fs.readSync(fd, chunk, 0, Math.min(chunk.length, end - pos), pos);
                fs.writeSync(outFd, decipher.update(chunk.subarray(0, n)));
                pos += n;
            }
            fs.writeSync(outFd, decipher.final()); // lanza si la frase o los datos no cuadran
        } catch (e) {
            fs.closeSync(outFd);
            fs.rmSync(outFile, { force: true }); // nunca dejar datos sin verificar
            throw new Error('Frase incorrecta o fichero dañado');
        }
        fs.closeSync(outFd);
    } finally {
        fs.closeSync(fd);
    }
};

module.exports = { writeEncryptedExport, decryptExportFile, MAGIC };
