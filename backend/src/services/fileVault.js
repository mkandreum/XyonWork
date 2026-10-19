/**
 * Cifrado en reposo de los ficheros privados (nominas y justificantes).
 *
 * Formato: "XYF1" (4 bytes) + IV (12) + tag GCM (16) + datos cifrados con AES-256-GCM.
 * La clave se deriva con HKDF de la clave de la instancia (ENCRYPTION_KEY, ver encryptionUtils):
 * asi los ficheros no comparten clave con los secretos guardados en la BD.
 *
 * Los ficheros antiguos sin cifrar se siguen leyendo y sweepPrivateFiles() los cifra al arrancar.
 * IMPORTANTE: sin ENCRYPTION_KEY (o con otra distinta) los ficheros no se pueden leer; la clave
 * debe estar en el paquete de secretos del backup (docs/compliance/06-backup-dr.md).
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { keyCandidates } = require('../utils/encryptionUtils');

const MAGIC = Buffer.from('XYF1');
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const HEADER_LENGTH = MAGIC.length + IV_LENGTH + TAG_LENGTH;

const PRIVATE_DIR = path.join(__dirname, '../../uploads/private');
const LEGACY_DIR = path.join(__dirname, '../../uploads');
const PRIVATE_TYPES = ['payrolls', 'justifications'];

const deriveFileKey = (baseKey) => Buffer.from(crypto.hkdfSync('sha256', baseKey, Buffer.from('xyon-files'), Buffer.from('v1'), 32));

const isEncryptedBuffer = (buf) => buf.length >= HEADER_LENGTH && buf.subarray(0, MAGIC.length).equals(MAGIC);

const encryptBuffer = (plain) => {
    const key = deriveFileKey(keyCandidates()[0].key);
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const data = Buffer.concat([cipher.update(plain), cipher.final()]);
    return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), data]);
};

/** @returns {{ plain: Buffer, keyName: string|null }} keyName null = fichero antiguo sin cifrar */
const decryptBuffer = (buf) => {
    if (!isEncryptedBuffer(buf)) return { plain: buf, keyName: null };
    const iv = buf.subarray(MAGIC.length, MAGIC.length + IV_LENGTH);
    const tag = buf.subarray(MAGIC.length + IV_LENGTH, HEADER_LENGTH);
    const data = buf.subarray(HEADER_LENGTH);
    for (const candidate of keyCandidates()) {
        try {
            const decipher = crypto.createDecipheriv('aes-256-gcm', deriveFileKey(candidate.key), iv);
            decipher.setAuthTag(tag);
            return { plain: Buffer.concat([decipher.update(data), decipher.final()]), keyName: candidate.name };
        } catch (e) {
            // probar la siguiente clave
        }
    }
    throw new Error('No se pudo descifrar el fichero (ENCRYPTION_KEY distinta a la usada al cifrarlo)');
};

/** Escritura atomica: fichero temporal 0600 en el mismo directorio + rename. */
const writeAtomic = (filePath, content) => {
    const tmp = `${filePath}.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
    fs.writeFileSync(tmp, content, { mode: 0o600 });
    fs.renameSync(tmp, filePath);
};

/** Cifra un fichero recien subido (no hace nada si ya esta cifrado). */
const encryptFileInPlace = (filePath) => {
    const buf = fs.readFileSync(filePath);
    if (isEncryptedBuffer(buf)) return false;
    writeAtomic(filePath, encryptBuffer(buf));
    return true;
};

/** Contenido en claro de un fichero privado (cifrado o antiguo sin cifrar). */
const readPrivateFile = (filePath) => decryptBuffer(fs.readFileSync(filePath)).plain;

const listFiles = (dir) => {
    try {
        return fs.readdirSync(dir, { withFileTypes: true })
            // Fuera: ocultos (.gitkeep…) y temporales de writeAtomic
            .filter(d => d.isFile() && !d.name.startsWith('.') && !d.name.includes('.tmp-'))
            .map(d => path.join(dir, d.name));
    } catch (e) {
        return [];
    }
};

/**
 * Cifra los ficheros privados que sigan en claro y vuelve a cifrar con la clave actual los que
 * solo se pueden leer con una clave antigua. Idempotente; seguro de ejecutar en cada arranque.
 */
const sweepPrivateFiles = () => {
    const stats = { encrypted: 0, rekeyed: 0, failed: 0 };
    const dirs = PRIVATE_TYPES.flatMap(t => [path.join(PRIVATE_DIR, t), path.join(LEGACY_DIR, t)]);
    for (const file of dirs.flatMap(listFiles)) {
        try {
            const buf = fs.readFileSync(file);
            if (buf.length === 0) continue;
            if (!isEncryptedBuffer(buf)) {
                writeAtomic(file, encryptBuffer(buf));
                stats.encrypted++;
                continue;
            }
            const { plain, keyName } = decryptBuffer(buf);
            if (keyName !== 'primary') {
                writeAtomic(file, encryptBuffer(plain));
                stats.rekeyed++;
            }
        } catch (e) {
            stats.failed++;
            console.error(`[files] ${path.basename(file)}: ${e.message}`);
        }
    }
    return stats;
};

const CONTENT_TYPES = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const contentTypeFor = (filePath) => CONTENT_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';

module.exports = {
    PRIVATE_TYPES,
    isEncryptedBuffer,
    encryptBuffer,
    decryptBuffer,
    encryptFileInPlace,
    readPrivateFile,
    sweepPrivateFiles,
    contentTypeFor
};
