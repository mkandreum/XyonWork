#!/usr/bin/env node
/**
 * Descifra un fichero cifrado por la aplicación (nómina, justificante o copia previa a una
 * migración en uploads/backups) con la ENCRYPTION_KEY de la instancia.
 *   ENCRYPTION_KEY=... node scripts/decrypt-file.js <cifrado> <salida>
 */
const fs = require('fs');
const { decryptBuffer } = require('../src/services/fileVault');

const [input, output] = process.argv.slice(2);
if (!input || !output) {
    console.error('Uso: ENCRYPTION_KEY=... node scripts/decrypt-file.js <cifrado> <salida>');
    process.exit(2);
}
try {
    const { plain, keyName } = decryptBuffer(fs.readFileSync(input));
    fs.writeFileSync(output, plain, { mode: 0o600 });
    console.log(keyName ? `✅ Descifrado (clave: ${keyName}) → ${output}` : `ℹ️ El fichero no estaba cifrado; copiado a ${output}`);
} catch (e) {
    console.error('❌', e.message);
    process.exit(1);
}
