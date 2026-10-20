#!/usr/bin/env node
/**
 * Alta de un cliente (instancia propia en Coolify): valida el código de empresa, genera secretos
 * únicos y deja el .env listo para pegar en Coolify. No llama a ninguna API ni guarda nada en git.
 *
 *   node deploy/new-tenant.cjs <codigo> [--domain rrhh.cliente.com] [--plan basico|profesional|empresa]
 *        [--company "Nombre S.L."] [--admin-email admin@cliente.com]
 *
 * Crea deploy/tenants/<codigo>.env (permisos 600) y actualiza deploy/tenants/registry.json.
 * Ver docs/compliance/17-alta-cliente-coolify.md.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT_DOMAIN = 'xyonwork.com';
const RESERVED = new Set(['app', 'api', 'admin', 'www', 'status', 'soporte', 'mail', 'cdn', 'assets']);
const PLANS = ['basico', 'profesional', 'empresa'];
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

const args = process.argv.slice(2);
const opt = (name, def = null) => { const i = args.indexOf(name); return i === -1 ? def : args[i + 1]; };
const code = (args[0] || '').trim().toLowerCase();

const fail = (m) => { console.error(`❌ ${m}`); process.exit(1); };
if (!code || code.startsWith('--')) fail('Uso: node deploy/new-tenant.cjs <codigo> [--domain …] [--plan …] [--company …] [--admin-email …]');
if (!LABEL.test(code)) fail('Código no válido: minúsculas, números y guiones (no al principio ni al final)');
if (RESERVED.has(code)) fail(`"${code}" está reservado`);

const domain = (opt('--domain') || `${code}.${ROOT_DOMAIN}`).toLowerCase();
if (!domain.split('.').every(l => LABEL.test(l)) || domain.split('.').length < 2) fail('Dominio no válido');
const plan = opt('--plan', 'profesional');
if (!PLANS.includes(plan)) fail(`Plan no válido (${PLANS.join(', ')})`);
const company = opt('--company', code);
const adminEmail = opt('--admin-email', `admin@${domain}`);

const dir = path.join(__dirname, 'tenants');
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const envFile = path.join(dir, `${code}.env`);
if (fs.existsSync(envFile)) fail(`${envFile} ya existe: no se sobrescriben secretos de un cliente existente`);

const b64 = (n) => crypto.randomBytes(n).toString('base64');
// Contraseña inicial que cumple la política (12+, mayúscula, minúscula, número y símbolo)
const initialPassword = `Xy${crypto.randomBytes(9).toString('base64url')}#${crypto.randomInt(10, 99)}a`;

const env = {
    // Identidad de la instancia
    FRONTEND_URL: `https://${domain}`,
    ADMIN_EMAIL: adminEmail,
    ADMIN_INITIAL_PASSWORD: initialPassword,
    // Secretos únicos de este cliente (nunca compartir entre clientes)
    JWT_SECRET: b64(48),
    ENCRYPTION_KEY: b64(32),
    POSTGRES_PASSWORD: crypto.randomBytes(24).toString('hex'),
    POSTGRES_DB: 'xyonempleados_db',
    // Copias de seguridad (servicio backup)
    BACKUP_PASSWORD: b64(32),
    BACKUP_HOST_TAG: code,
    BACKUP_OFFSITE_REPOSITORY: plan === 'basico' ? '' : `s3:https://<endpoint-s3-ue>/xyon-backups/${code}`,
    BACKUP_S3_ACCESS_KEY_ID: '',
    BACKUP_S3_SECRET_ACCESS_KEY: '',
    BACKUP_HEALTHCHECK_URL: '',
    // Plan contratado (activa módulos, ver docs/compliance/18-planes.md)
    XYON_PLAN: plan,
    // Zona horaria (Canarias: Atlantic/Canary)
    TZ: 'Europe/Madrid',
    REPORT_TIMEZONE: 'Europe/Madrid',
    MFA_REQUIRED_FOR_ADMIN: 'true',
};

const body = [
    `# XyonEmpleados — ${company} (${domain}) · plan ${plan}`,
    `# Generado ${new Date().toISOString()}. Pegar en Coolify → Environment Variables.`,
    '# Guardar ENCRYPTION_KEY, JWT_SECRET, POSTGRES_PASSWORD y BACKUP_PASSWORD en el gestor de secretos',
    '# (sin ellos las copias no se pueden restaurar) y BORRAR este fichero después.',
    ...Object.entries(env).map(([k, v]) => `${k}=${v}`),
    '',
].join('\n');
fs.writeFileSync(envFile, body, { mode: 0o600 });

const registryFile = path.join(dir, 'registry.json');
const registry = fs.existsSync(registryFile) ? JSON.parse(fs.readFileSync(registryFile, 'utf8')) : [];
registry.push({ code, domain, company, plan, createdAt: new Date().toISOString(), status: 'pendiente-despliegue' });
fs.writeFileSync(registryFile, JSON.stringify(registry, null, 2) + '\n', { mode: 0o600 });

const own = !domain.endsWith(`.${ROOT_DOMAIN}`);
console.log(`✅ ${company}: ${envFile}

Siguientes pasos (detalle en docs/compliance/17-alta-cliente-coolify.md):
 1. DNS: ${own ? `el cliente crea un CNAME ${domain} → tu servidor (y Coolify emite su certificado)` : `ya cubierto por el comodín *.${ROOT_DOMAIN}`}
 2. Coolify → New Resource → Docker Compose desde el repo XyonEmpleados (rama main)
 3. Pega las variables de ${path.relative(process.cwd(), envFile)}; dominio del servicio app: https://${domain} (puerto 3000)
 4. ${plan === 'basico' ? 'Plan básico: copia solo local' : 'Rellena BACKUP_S3_* (bucket del cliente, UE) y BACKUP_HEALTHCHECK_URL'}
 5. Deploy → entra como ${adminEmail} con la contraseña inicial → activa la verificación en dos pasos
 6. Ajustes → App móvil: QR y código "${own ? domain : code}" para los empleados
 7. Guarda los secretos en el gestor y borra ${path.basename(envFile)}`);
