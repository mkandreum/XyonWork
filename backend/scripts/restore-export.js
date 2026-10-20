#!/usr/bin/env node
/**
 * Restaura un export cifrado (.xyonbackup) generado en Administración → Copias y exportación.
 *
 *   node scripts/restore-export.js <fichero.xyonbackup> [--to <carpeta>] [--restore-db] [--restore-uploads <ruta>]
 *
 * - Sin opciones: descifra y extrae en una carpeta (manifest.json, db.dump, uploads/).
 * - --restore-db: pg_restore --clean en DATABASE_URL (en una transacción: si falla, no cambia nada).
 * - --restore-uploads <ruta>: copia uploads/ a esa ruta (p. ej. /app/uploads con la app parada).
 * La frase se lee de XYON_EXPORT_PASSPHRASE o se pide por teclado.
 * El servidor nuevo debe usar la MISMA ENCRYPTION_KEY para abrir nóminas y justificantes.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { execFileSync } = require('child_process');
const { decryptExportFile } = require('../src/services/fullExport');

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--') && !['--to', '--restore-uploads'].includes(args[args.indexOf(a) - 1]));
const opt = (name) => { const i = args.indexOf(name); return i === -1 ? null : args[i + 1]; };
if (!file || !fs.existsSync(file)) {
    console.error('Uso: node scripts/restore-export.js <fichero.xyonbackup> [--to <carpeta>] [--restore-db] [--restore-uploads <ruta>]');
    process.exit(2);
}

const askHidden = (q) => new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(q)) rl.output.write(s); };
    rl.question(q, (a) => { rl.close(); process.stdout.write('\n'); resolve(a); });
});

(async () => {
    const passphrase = process.env.XYON_EXPORT_PASSPHRASE || await askHidden('Frase del export: ');
    const target = path.resolve(opt('--to') || `xyon-restore-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    fs.mkdirSync(target, { recursive: true, mode: 0o700 });
    const tgz = path.join(os.tmpdir(), `xyon-export-${process.pid}.tar.gz`);
    try {
        console.log('🔓 Descifrando y verificando…');
        decryptExportFile(file, passphrase, tgz);
        execFileSync('tar', ['-xzf', tgz, '-C', target], { stdio: 'inherit' });
    } finally {
        fs.rmSync(tgz, { force: true });
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(target, 'manifest.json'), 'utf8'));
    console.log(`✅ Extraído en ${target} (export del ${manifest.createdAt}, versión ${manifest.appVersion})`);

    if (args.includes('--restore-db')) {
        if (!process.env.DATABASE_URL) throw new Error('Define DATABASE_URL para --restore-db');
        const url = new URL(process.env.DATABASE_URL);
        for (const p of ['schema', 'connection_limit', 'pool_timeout', 'pgbouncer']) url.searchParams.delete(p);
        console.log('🗄️  Restaurando base de datos (pg_restore --clean, transacción única)…');
        execFileSync(process.env.PG_RESTORE_BIN || 'pg_restore', ['--clean', '--if-exists', '--no-owner', '--single-transaction', '--dbname', url.toString(), path.join(target, 'db.dump')], { stdio: 'inherit' });
        console.log('✅ Base de datos restaurada');
    }
    const uploadsTo = opt('--restore-uploads');
    if (uploadsTo) {
        console.log(`📁 Copiando ficheros a ${uploadsTo}…`);
        fs.cpSync(path.join(target, 'uploads'), uploadsTo, { recursive: true });
        console.log('✅ Ficheros restaurados');
    }
    console.log('Recuerda: arranca la app con la misma ENCRYPTION_KEY y JWT_SECRET de la instancia original.');
})().catch((e) => { console.error('❌', e.message); process.exit(1); });
