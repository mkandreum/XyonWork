#!/usr/bin/env node
/**
 * Contrasta las llamadas HTTP del cliente (web, y opcionalmente la app Android) con las rutas
 * declaradas en backend/src/routes.js: detecta llamadas a rutas que no existen o con el método
 * equivocado (p. ej. un PUT que el servidor nunca implementó).
 *
 *   node scripts/audit-api-contract.js                      # solo la web
 *   node scripts/audit-api-contract.js ../XyonWorkApp       # web + app Android (Retrofit)
 *
 * Sale con código 1 si hay llamadas sin ruta.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const normalize = (p) => p
    .split('?')[0].replace(/^\/+|\/+$/g, '')
    .replace(/\$\{[^}]+\}/g, ':p')   // ${id}
    .replace(/\{[^}]+\}/g, ':p')     // {id} (Retrofit)
    .replace(/:[A-Za-z_]+/g, ':p');  // :id (Express)

const walk = (dir, exts, out = []) => {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', 'dist', 'build', '.git'].includes(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, exts, out);
        else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
    }
    return out;
};

// Rutas del backend
const routesSrc = fs.readFileSync(path.join(root, 'backend/src/routes.js'), 'utf8');
const routes = [];
for (const m of routesSrc.matchAll(/router\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/g)) {
    routes.push({ method: m[1].toUpperCase(), parts: normalize(m[2]).split('/') });
}

const exists = (method, p) => {
    const parts = normalize(p).split('/');
    return routes.some((r) => r.method === method && r.parts.length === parts.length &&
        r.parts.every((seg, i) => seg === parts[i] || seg === ':p' || parts[i] === ':p'));
};

const calls = [];
// Web: api.get('/x'), api.post<T>(`/x/${id}`) ...
const webFiles = ['services', 'hooks', 'components', 'pages', 'utils'].flatMap((d) => walk(path.join(root, d), ['.ts', '.tsx']));
for (const file of webFiles) {
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/\bapi\.(get|post|put|patch|delete)(?:<[^>]*>)?\(\s*['"`]([^'"`]+)['"`]/g)) {
        calls.push({ method: m[1].toUpperCase(), path: m[2], where: path.relative(root, file) });
    }
}
// App Android (Retrofit): @GET("x"), @POST("x/{id}") ...
const appDir = process.argv[2] && path.resolve(process.argv[2]);
if (appDir) {
    for (const file of walk(appDir, ['.kt'])) {
        const text = fs.readFileSync(file, 'utf8');
        for (const m of text.matchAll(/@(GET|POST|PUT|PATCH|DELETE)\("([^"]+)"\)/g)) {
            calls.push({ method: m[1], path: m[2], where: path.relative(appDir, file) });
        }
    }
}

const missing = calls.filter((c) => !exists(c.method, c.path));
console.log(`Rutas del backend: ${routes.length} · llamadas del cliente: ${calls.length}`);
if (missing.length === 0) {
    console.log('OK: todas las llamadas tienen ruta en el backend.');
} else {
    console.log(`\n${missing.length} llamada(s) sin ruta en el backend:`);
    for (const c of missing) console.log(`  ${c.method} ${c.path}   <- ${c.where}`);
    process.exit(1);
}
