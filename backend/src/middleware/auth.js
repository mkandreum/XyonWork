const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    console.error('❌ FATAL ERROR: JWT_SECRET environment variable is not set');
    console.error('Generate one with: openssl rand -base64 64');
    process.exit(1);
}

const prisma = require('../lib/prisma');
const { readSessionCookie, mfaRequiredForAdmin } = require('../services/session');
const supportAccess = require('../services/supportAccess');
const { logAudit } = require('../services/auditService');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
// Rutas disponibles para un ADMIN que aún no ha activado la verificación en dos pasos
const MFA_SETUP_ALLOWED = [/^\/auth\/mfa\//, /^\/auth\/logout(-all)?$/, /^\/users\/profile$/, /^\/users\/change-password$/, /^\/notifications(\/|$)/];

if (JWT_SECRET.length < 32) {
    console.warn('[SECURITY] JWT_SECRET is shorter than 32 chars. Use: openssl rand -base64 64');
}

/**
 * Verifica el JWT (solo HS256) y recarga rol/departamento desde la BD,
 * de modo que cambios de rol o usuarios eliminados surtan efecto de inmediato.
 * req.user mantiene la forma { userId, role, department } (compatible con clientes).
 */
exports.authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const parts = authHeader ? authHeader.split(' ') : [];
    const bearer = parts.length === 2 && /^Bearer$/i.test(parts[0]) ? parts[1] : null;
    // Web: cookie HttpOnly (services/session.js). Android/API: cabecera Bearer.
    const cookie = bearer ? null : readSessionCookie(req);
    const token = bearer || cookie;

    if (!token) {
        return res.status(401).json({ error: 'No token provided', code: 'NO_TOKEN' });
    }

    // CSRF: con cookie, las peticiones que modifican datos deben llevar una cabecera que un
    // formulario de otro sitio no puede enviar (el navegador la bloquea sin CORS).
    if (cookie && !SAFE_METHODS.has(req.method) && req.headers['x-requested-with'] !== 'XMLHttpRequest') {
        return res.status(403).json({ error: 'Petición no permitida', code: 'CSRF' });
    }

    jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }, async (err, payload) => {
        if (err) {
            if (err.name === 'TokenExpiredError') {
                return res.status(403).json({ error: 'Token expired', code: 'TOKEN_EXPIRED' });
            }
            return res.status(403).json({ error: 'Invalid token', code: 'INVALID_TOKEN' });
        }
        try {
            const dbUser = await prisma.user.findUnique({
                where: { id: String(payload.userId) },
                select: { id: true, email: true, role: true, department: true, active: true, tokenVersion: true, mfaEnabled: true }
            });
            if (!dbUser) {
                return res.status(401).json({ error: 'User no longer exists', code: 'INVALID_TOKEN' });
            }
            // Sesión de soporte de Xyon Platforms: solo mientras la empresa mantenga el acceso activo
            if (supportAccess.isSupportEmail(dbUser.email)) {
                return supportSession(req, res, next, payload, dbUser);
            }
            if (dbUser.active === false) {
                return res.status(401).json({ error: 'Account disabled', code: 'ACCOUNT_DISABLED' });
            }
            // Sesion revocada (cambio de contraseña, "cerrar todas las sesiones", baja…).
            // Tokens anteriores a esta version no llevan "tv": cuentan como 0.
            if ((payload.tv || 0) !== (dbUser.tokenVersion || 0)) {
                return res.status(401).json({ error: 'Session revoked', code: 'SESSION_REVOKED' });
            }
            req.user = {
                userId: dbUser.id,
                role: dbUser.role,
                department: dbUser.department,
                mfaSetupRequired: dbUser.role === 'ADMIN' && !dbUser.mfaEnabled && mfaRequiredForAdmin(),
            };
            // Admin sin MFA: solo puede activarlo (y ver su perfil / cambiar contraseña / salir).
            // Así no accede a datos por rutas de responsable ni por comprobaciones de rol internas.
            if (req.user.mfaSetupRequired && !MFA_SETUP_ALLOWED.some(re => re.test(req.path))) {
                return res.status(403).json({ error: 'Activa la verificación en dos pasos desde Mi perfil en la web para continuar', code: 'MFA_SETUP_REQUIRED' });
            }
            next();
        } catch (e) {
            console.error('Auth user lookup failed:', e);
            res.status(500).json({ error: 'Authentication error' });
        }
    });
};

// Lo que el soporte de Xyon nunca puede hacer, aunque la empresa le haya dado acceso: tocar el propio
// acceso de soporte, exportar la base de datos entera ni cambiar credenciales de la cuenta técnica.
const SUPPORT_BLOCKED = [/^\/admin\/support-access/, /^\/admin\/export/, /^\/auth\/mfa\//, /^\/users\/change-password$/, /^\/users\/me\/export$/];
// Lecturas periódicas de la interfaz: no aportan nada al registro
const SUPPORT_QUIET = [/^\/notifications(\/|$)/, /^\/plan$/, /^\/version$/];

async function supportSession(req, res, next, payload, dbUser) {
    try {
        const state = await supportAccess.getState();
        if (!supportAccess.isActive(state) || (payload.tv || 0) !== (dbUser.tokenVersion || 0)) {
            return res.status(401).json({ error: 'El acceso de soporte ha terminado', code: 'SUPPORT_EXPIRED' });
        }
        if (SUPPORT_BLOCKED.some(re => re.test(req.path))) {
            return res.status(403).json({ error: 'No disponible en una sesión de soporte', code: 'SUPPORT_FORBIDDEN' });
        }
        req.user = { userId: dbUser.id, role: 'ADMIN', department: dbUser.department, support: true, mfaSetupRequired: false };
        // Todo lo que hace el soporte queda registrado y la empresa lo ve (Configuración → Soporte)
        if (!SUPPORT_QUIET.some(re => re.test(req.path))) {
            void logAudit(dbUser.id, 'SUPPORT_REQUEST', 'SUPPORT', null, { method: req.method, path: req.path }, req);
        }
        next();
    } catch (e) {
        console.error('Support session check failed:', e);
        res.status(500).json({ error: 'Authentication error' });
    }
}

exports.isAdmin = (req, res, next) => {
    if (!req.user || req.user.role !== 'ADMIN') {
        return res.status(403).json({ error: 'Access denied. Admin rights required.' });
    }
    // Administradores: verificación en dos pasos obligatoria (MFA_REQUIRED_FOR_ADMIN=false lo desactiva)
    if (req.user.mfaSetupRequired) {
        return res.status(403).json({ error: 'Activa la verificación en dos pasos desde Mi perfil en la web para usar la administración', code: 'MFA_SETUP_REQUIRED' });
    }
    next();
};

exports.isManagerOrAdmin = (req, res, next) => {
    if (!req.user || (req.user.role !== 'MANAGER' && req.user.role !== 'ADMIN')) {
        return res.status(403).json({ error: 'Access denied. Manager or Admin rights required.' });
    }
    next();
};

/**
 * Valida que un manager solo pueda acceder a su departamento
 * Los admins tienen acceso a todos los departamentos
 * El departamento puede venir de: params.department, query.department, o body.department
 */
exports.validateManagerDepartment = async (req, res, next) => {
    try {
        // Los admins pueden acceder a cualquier departamento
        if (req.user.role === 'ADMIN') {
            return next();
        }

        // Obtener departamento solicitado
        const requestedDept = req.params.department || req.params.dept || 
                             req.query.department || req.body.department;

        // Si no se especifica departamento, se asume que usa el del token
        if (!requestedDept) {
            return next();
        }

        // Validar que el manager solo acceda a su departamento
        if (req.user.department !== requestedDept) {
            return res.status(403).json({ 
                error: 'No autorizado para acceder a datos de este departamento',
                code: 'DEPARTMENT_FORBIDDEN'
            });
        }

        next();
    } catch (error) {
        console.error('Error in validateManagerDepartment middleware:', error);
        res.status(500).json({ error: 'Error validando permisos de departamento' });
    }
};
