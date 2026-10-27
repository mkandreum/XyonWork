const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = rateLimit;
const { getRealIp } = require('./utils/requestInfo');
const { getTodayRange } = require('./utils/fichajeUtils');
const { buildAssetLinks } = require('./utils/appLinks');
const { sendShiftReminders } = require('./services/shiftReminderService');
require('dotenv').config();

// Monitor centralizado (errores + latido). Si faltan MONITOR_URL o MONITOR_KEY el SDK
// queda inerte y no hace ni una peticion: es seguro tenerlo siempre cargado.
const monitor = require('./utils/xyon-monitor');
monitor.init({
    url: process.env.MONITOR_URL,
    key: process.env.MONITOR_KEY,
    name: process.env.APP_NAME || 'XyonWork',
    release: process.env.APP_VERSION,
    // Ordenes que llegan desde el panel en el latido (p.ej. "copia ahora")
    onActions: async (actions) => {
        if (!actions.includes('backup')) return;
        const fs = require('node:fs');
        const dir = process.env.BACKUP_CONTROL_DIR || '/control';
        try {
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(`${dir}/request`, String(Date.now()));
            console.log('[backup] copia solicitada desde el panel');
        } catch (e) {
            console.warn('[backup] no se pudo solicitar la copia:', e.message);
        }
    },
    metrics: async () => {
        // require perezoso: prisma se carga mas abajo y aqui corre cada 5 minutos
        const prisma = require('./lib/prisma');
        const fs = require('node:fs');
        const [total, active, pushSubs, mig, dbSize] = await Promise.all([
            prisma.user.count({ where: { deletedAt: null } }),
            prisma.user.count({ where: { deletedAt: null, active: true } }),
            prisma.pushSubscription.count(),
            // bigint/numeric llegan como BigInt o Decimal: Number() antes de serializar o JSON.stringify revienta
            // Las migraciones las aplica prisma/runMigrations.js en "_AppMigrations" (no existe _prisma_migrations)
            prisma.$queryRaw`SELECT COUNT(*)::int AS applied, (EXTRACT(EPOCH FROM MAX("executedAt")) * 1000)::bigint AS last FROM "_AppMigrations"`.catch(() => []),
            prisma.$queryRaw`SELECT pg_database_size(current_database()) AS bytes`.catch(() => []),
        ]);
        // Estado que deja el contenedor de copias en el volumen compartido
        let backups = { scheduled: false };
        try {
            const st = JSON.parse(fs.readFileSync(`${process.env.BACKUP_CONTROL_DIR || '/control'}/status.json`, 'utf8'));
            backups = {
                scheduled: true,
                kind: st.kind || 'restic',
                lastAt: Number(st.lastAt) || undefined,
                lastOk: st.ok === true,
                lastSizeBytes: Number(st.sizeBytes) || undefined,
                count: Number(st.count) || undefined,
                totalBytes: Number(st.totalBytes) || undefined,
                keep: Number(st.keep) || undefined,
                lastError: st.error || undefined,
            };
        } catch { /* volumen sin montar o sin copias todavia */ }
        return {
            users: { total, active },
            push: { subscriptions: pushSubs },
            // Plan: el panel manda si lo has rellenado a mano; esto es solo el respaldo que reporta la app
            plan: {
                name: process.env.PLAN_NAME || process.env.XYON_PLAN || undefined,
                seats: Number(process.env.XYON_MAX_USERS) || undefined,
            },
            migrations: {
                applied: Number(mig?.[0]?.applied) || 0,
                lastAt: Number(mig?.[0]?.last) || undefined,
            },
            db: { sizeBytes: Number(dbSize?.[0]?.bytes) || undefined },
            backups,
        };
    },
});

const app = express();
app.set('trust proxy', 1); // Trust first proxy (Vite/Nginx)
const PORT = process.env.PORT || 3000;

// Security Middleware
const isDevelopment = process.env.NODE_ENV !== 'production';

app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: isDevelopment ? false : {
        directives: {
            defaultSrc: ["'self'"],
            imgSrc: ["'self'", "data:", "blob:"],
            connectSrc: ["'self'"],
            // Sin 'unsafe-inline': el arranque está en /boot.js (protección real frente a XSS)
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            fontSrc: ["'self'", "data:"],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
            frameAncestors: ["'none'"]
        },
    },
    hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true
    },
    noSniff: true,
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));
app.disable('x-powered-by'); // Hide Express signature

// Browser features the portal never uses are switched off (helmet does not set this header).
// Geolocation stays allowed for this origin only: the web sends the location when clocking in at
// the office (hooks/useFichaje.ts) and departments with a geofence reject a clock-in without it.
app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self), payment=(), usb=(), serial=(), hid=(), midi=()');
    next();
});

// Rate Limiting - Clave por IP REAL del cliente.
// Detras de Cloudflare req.ip puede resolver a un IP del borde (compartido entre
// usuarios) o cambiar en cada peticion; getRealIp (cf-connecting-ip / XFF) da el IP
// verdadero, que es el que ya se registra en los logs de seguridad.
const clientIpKey = (req) => ipKeyGenerator(getRealIp(req) || req.ip);

// Rate Limiting - General
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 1000, // Increased to 1000 to prevent false positives on dashboard load
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: clientIpKey,
    message: { error: 'Too many requests from this IP, please try again after 15 minutes' }
});

// Rate Limiting - Strict for Authentication
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // Only 5 login attempts per 15 minutes
    skipSuccessfulRequests: true, // Don't count successful logins
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: clientIpKey,
    message: { error: 'Too many login attempts. Please try again in 15 minutes' }
});

// Rate Limiting - por cuenta: frena ataques distribuidos (muchas IP contra un mismo email).
// Cuenta solo intentos fallidos; 10 cada 15 min por email.
const loginAccountLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => 'acct:' + String((req.body && req.body.email) || '').trim().toLowerCase().slice(0, 254),
    message: { error: 'Demasiados intentos fallidos para esta cuenta. Inténtalo en 15 minutos.' }
});

// Rate Limiting - forgot/reset password (cuenta tambien las peticiones correctas: evita spam de emails)
const passwordResetLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: clientIpKey,
    message: { error: 'Too many requests. Please try again later.' }
});

// Rate Limiting - forgot-password POR EMAIL.
// El IP de origen puede rotar (bots/proxies), asi que el limitador por IP no basta:
// aqui la clave es la cuenta objetivo, no quien hace la peticion.
const passwordResetEmailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 3,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        return email ? `reset-email:${email.slice(0, 254)}` : clientIpKey(req);
    },
    message: { error: 'Too many requests. Please try again later.' }
});

// Rate Limiting - segundo factor: intentos fallidos por cuenta (no por IP). El token del paso MFA
// vale 5 min; sin este límite se podrían probar códigos de 6 dígitos desde muchas IP.
const { verifyMfaChallenge } = require('./services/session');
const mfaAccountLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 5,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        const challenge = verifyMfaChallenge(req.body && req.body.mfaToken);
        return challenge ? `mfa:${challenge.sub}` : clientIpKey(req);
    },
    message: { error: 'Demasiados códigos incorrectos. Vuelve a iniciar sesión en unos minutos.', code: 'MFA_LOCKED' }
});

// Export limiters for use in routes
module.exports.mfaAccountLimiter = mfaAccountLimiter;
module.exports.authLimiter = authLimiter;
module.exports.passwordResetLimiter = passwordResetLimiter;
module.exports.passwordResetEmailLimiter = passwordResetEmailLimiter;
module.exports.loginAccountLimiter = loginAccountLimiter;

// Apply rate limiter to all requests
app.use(limiter);

// Middleware - CORS Configuration (SECURE)
const sameOrigin = (origin, req) => {
    try {
        const host = req.headers['x-forwarded-host'] || req.headers.host;
        return !!host && new URL(origin).host === String(host).split(',')[0].trim();
    } catch {
        return false;
    }
};
const corsOptionsFor = (req) => ({
    origin: function (origin, callback) {
        // No Origin header: native app, curl, server-to-server (no browser CORS involved)
        if (!origin) return callback(null, true);

        // FRONTEND_URL puede ser una lista separada por comas
        const allowed = (process.env.FRONTEND_URL || '').split(',').map(o => o.trim().replace(/\/$/, '')).filter(Boolean);
        // Fail closed: without FRONTEND_URL only the app's own origin (web served by this server) is allowed
        if (allowed.includes(origin) || sameOrigin(origin, req)) return callback(null, true);
        callback(new Error('Not allowed by CORS'));
    },
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    // El API usa Bearer token (no cookies): credentials no es necesario
    maxAge: 86400 // 24 hours
});
app.use(cors((req, cb) => cb(null, corsOptionsFor(req))));
app.use(express.json({ limit: '100kb' })); // Body limit to prevent DoS
// El enlace de recuperación lleva el token y el email en la URL: el registro de accesos no debe guardarlos
morgan.token('safe-url', (req) => {
    const url = req.originalUrl || req.url || '';
    return /^\/reset-password(\?|$)/.test(url) ? '/reset-password?[oculto]' : url;
});
morgan.token('safe-referrer', (req) => String(req.headers.referer || req.headers.referrer || '-').replace(/(\/reset-password)\?.*$/, '$1?[oculto]'));
const accessLogFormat = ':remote-addr - :remote-user [:date[clf]] ":method :safe-url HTTP/:http-version" :status :res[content-length] ":safe-referrer" ":user-agent"';
app.use(morgan(isDevelopment ? ':method :safe-url :status :response-time ms' : accessLogFormat));

// Serve uploaded files statically
// Serve ONLY public files statically (logos, avatars)
app.use('/uploads/public', express.static(path.join(__dirname, '../uploads/public'), {
    maxAge: '1d', // Cache for 1 day
    etag: true,
    lastModified: true,
    dotfiles: 'deny',
    index: false,
    setHeaders: (res) => {
        // Evita ejecucion de contenido subido (p.ej. SVG/HTML antiguos) en el origen de la app
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    }
}));

// Serve a SW-killer: unregisters itself and deletes all caches
// This ensures any previously installed SW gets nuked on next check
app.get('/sw.js', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('Content-Type', 'application/javascript');
    res.send(`
// Self-destructing service worker - removes itself and all caches
self.addEventListener('install', function() { self.skipWaiting(); });
self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(names) {
      return Promise.all(names.map(function(n) { return caches.delete(n); }));
    }).then(function() {
      return self.registration.unregister();
    }).then(function() {
      return self.clients.matchAll({ type: 'window' });
    }).then(function(clients) {
      clients.forEach(function(c) { c.navigate(c.url); });
    })
  );
});
`);
});
app.get('/registerSW.js', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/javascript');
    res.send('// No service worker');
});
app.get('/push-sw.js', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(path.join(__dirname, '../public/push-sw.js'));
});

// Android App Links: asociacion del dominio con la app (abre el reset de contraseña en
// la app). Requiere ANDROID_APP_CERT_SHA256; sin configurar devuelve 404 y el enlace
// sigue abriendose en el navegador.
app.get('/.well-known/assetlinks.json', (req, res) => {
    const assetLinks = buildAssetLinks();
    if (!assetLinks) {
        console.warn('[app-links] ANDROID_APP_CERT_SHA256 no configurado: los enlaces se abren en el navegador');
        return res.status(404).json({ error: 'App Links no configurados' });
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(assetLinks);
});

// Static files (build from frontend) with aggressive caching for hashed assets
app.use(express.static(path.join(__dirname, '../public'), {
    maxAge: '1y', // Cache hashed assets for 1 year
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
        // For HTML files, prevent caching to ensure users get the latest version
        // HTML y el script de arranque (detecta versiones nuevas): siempre la última versión
        if (filePath.endsWith('.html') || filePath.endsWith(`${path.sep}boot.js`)) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        }
        // For hashed assets (JS, CSS with hash in filename), aggressive caching
        else if (/\.[a-f0-9]{8,}\.(js|css|woff2?|ttf|eot|svg|png|jpg|jpeg|gif|webp|ico)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
        // For other assets, moderate caching
        else {
            res.setHeader('Cache-Control', 'public, max-age=86400'); // 1 day
        }
    }
}));

const routes = require('./routes');
const { createNotification } = require('./controllers/notificationController');

// API Routes
app.use('/api', routes);

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date() });
});

// Fallback for SPA
app.get('*', (req, res) => {
    // Don't serve index.html for API calls OR missing static assets
    if (req.path.startsWith('/api') ||
        req.path.startsWith('/uploads/') ||
        req.path.match(/\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot|pdf|doc|docx|xls|xlsx)$/)) {
        return res.status(404).json({ error: 'Resource not found' });
    }

    // EXTREME anti-cache headers
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');

    // Sin Clear-Site-Data: borrar la cache del origen en cada carga de una ruta de la SPA
    // (p.ej. /reset-password) obligaba al movil a bajar todo de nuevo y lo hacia muy lento.
    // El HTML ya va sin cache y los assets llevan hash, asi que no hace falta.

    res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Monitor centralizado: reporta los 5xx (y los uncaught del SDK) antes de responder
// con el error generico. Va antes del handler global para no cambiar su comportamiento.
app.use(monitor.expressErrorHandler());

// Error handler global: no filtrar detalles internos
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err && err.message === 'Not allowed by CORS') {
        return res.status(403).json({ error: 'Origin not allowed' });
    }
    if (err && (err.name === 'MulterError' || /^Invalid file type/.test(err.message || ''))) {
        return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File too large (max 10MB)' : 'Invalid upload' });
    }
    if (err && err.type === 'entity.too.large') {
        return res.status(413).json({ error: 'Payload too large' });
    }
    if (err && err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'Invalid JSON' });
    }
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
});

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = require('./lib/prisma');
const { createDefaultTemplates } = require('./services/emailTemplateService');

async function ensureAdminExists() {
    try {
        const adminEmail = process.env.ADMIN_EMAIL || 'admin@xyonempleados.com';
        const adminPassword = process.env.ADMIN_INITIAL_PASSWORD;

        if (!adminPassword) {
            console.error('❌ FATAL ERROR: ADMIN_INITIAL_PASSWORD environment variable is not set');
            console.error('This is required for initial admin user creation');
            console.error('Generate one with: openssl rand -base64 32');
            process.exit(1);
        }

        // Check if admin exists first to NOT reset password
        const existingAdmin = await prisma.user.findUnique({
            where: { email: adminEmail }
        });

        if (!existingAdmin) {
            const hashedPassword = await bcrypt.hash(adminPassword, 12); // Increased from 10 to 12 rounds
            await prisma.user.create({
                data: {
                    email: adminEmail,
                    name: 'Admin User',
                    password: hashedPassword,
                    role: 'ADMIN',
                    department: 'IT',
                    position: 'System Administrator',
                    joinDate: new Date(),
                }
            });
            console.log('✓ Admin user created successfully');
            console.warn('⚠️  IMPORTANT: Change the admin password immediately after first login!');
        } else {
            console.log('✓ Admin user already exists');
        }
    } catch (error) {
        console.error('Error ensuring admin exists:', error);
        process.exit(1); // Exit if admin creation fails
    }
}

async function initializeEmailTemplates() {
    try {
        console.log('📧 Initializing email templates...');
        await createDefaultTemplates();
        console.log('✓ Email templates initialized');
    } catch (error) {
        console.error('Error initializing email templates:', error);
        // Don't exit, just log the error
    }
}

// Recordatorio de fichaje 30 minutos antes del turno (ver services/shiftReminderService.js)
async function sendShiftReminderEmails() {
    try {
        await sendShiftReminders();
    } catch (error) {
        console.error('Error in sendShiftReminderEmails:', error);
    }
}

// Start server
Promise.all([
    ensureAdminExists(),
    initializeEmailTemplates()
]).then(() => {
    // Start reminder loop after startup
    setInterval(sendShiftReminderEmails, 5 * 60 * 1000); // every 5 minutes
    // Kick off once shortly after boot
    setTimeout(sendShiftReminderEmails, 30 * 1000);

    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });

    // Cifra en reposo nominas/justificantes antiguos que sigan en claro (idempotente).
    // Los ficheros en claro se siguen sirviendo mientras tanto, asi que no bloquea el arranque.
    setImmediate(() => {
        try {
            const { sweepPrivateFiles } = require('./services/fileVault');
            const s = sweepPrivateFiles();
            if (s.encrypted || s.rekeyed || s.failed) {
                console.log(`🔐 [files] cifrados ${s.encrypted}, recifrados ${s.rekeyed}, errores ${s.failed}`);
            }
        } catch (e) {
            console.error('🔐 [files] sweep failed:', e.message);
        }
    });
    // Minimización: la ubicación de los fichajes se borra a los GEO_RETENTION_DAYS (30 por defecto);
    // el registro de jornada (horas) se conserva 4 años. Una vez al arrancar y cada 24 h.
    const purgeGeo = async () => {
        try {
            const days = Math.max(1, parseInt(process.env.GEO_RETENTION_DAYS || '30', 10) || 30);
            const prisma = require('./lib/prisma');
            const r = await prisma.fichaje.updateMany({
                where: { timestamp: { lt: new Date(Date.now() - days * 86400000) }, OR: [{ latitude: { not: null } }, { longitude: { not: null } }, { accuracy: { not: null } }] },
                data: { latitude: null, longitude: null, accuracy: null },
            });
            if (r.count) console.log(`📍 [geo] ubicación eliminada de ${r.count} fichajes de más de ${days} días`);
        } catch (e) {
            console.error('📍 [geo] retention failed:', e.message);
        }
    };
    setTimeout(purgeGeo, 60 * 1000);
    setInterval(purgeGeo, 24 * 60 * 60 * 1000);

    // Datos sensibles que sigan en claro en la base de datos (versiones anteriores): se cifran una vez
    setTimeout(async () => {
        try {
            const n = await require('./services/fieldCrypto').encryptExisting(require('./lib/prisma'));
            if (n) console.log(`🔐 [db] ${n} campos sensibles cifrados`);
        } catch (e) {
            console.error('🔐 [db] cifrado de campos fallido:', e.message);
        }
    }, 30 * 1000);

    // IP y navegador de la auditoría: se borran a los AUDIT_IP_RETENTION_MONTHS (12 por defecto)
    const anonymizeAudit = () => require('./services/auditService').anonymizeOldAuditIps();
    setTimeout(anonymizeAudit, 90 * 1000);
    setInterval(anonymizeAudit, 24 * 60 * 60 * 1000);

    // Plazo legal de conservación del registro de jornada (4 años): por defecto solo informa
    // de cuántos fichajes han vencido; con RETENTION_PURGE_ENABLED=true los elimina.
    const retention = async () => {
        try {
            const { purgeExpiredFichajes } = require('./services/retentionService');
            const r = await purgeExpiredFichajes();
            if (r.expired) {
                console.log(r.dryRun
                    ? `🗓️ [retención] ${r.expired} fichajes superan el plazo de conservación (antes de ${r.cutoff.toISOString().slice(0, 10)}). Activa RETENTION_PURGE_ENABLED=true para eliminarlos.`
                    : `🗓️ [retención] eliminados ${r.purged} fichajes vencidos (antes de ${r.cutoff.toISOString().slice(0, 10)})`);
            }
        } catch (e) {
            console.error('🗓️ [retención] fallo:', e.message);
        }
    };
    setTimeout(retention, 2 * 60 * 1000);
    setInterval(retention, 24 * 60 * 60 * 1000);

    if (!process.env.ENCRYPTION_KEY) {
        console.warn('[SECURITY] ENCRYPTION_KEY not set: private files are encrypted with a key derived from JWT_SECRET. Set ENCRYPTION_KEY and keep it in the backup secrets.');
    }
});

