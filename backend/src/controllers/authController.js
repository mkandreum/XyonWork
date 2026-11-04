const { PrismaClient } = require('@prisma/client');
const prisma = require('../lib/prisma');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { describeClient } = require('../utils/requestInfo');
const { PASSWORD_MIN, PASSWORD_MAX } = require('../middleware/validation');
const { sendSession, signMfaChallenge, verifyMfaChallenge, publicUser, clearSessionCookie, mfaRequiredForAdmin } = require('../services/session');
const totp = require('../services/totp');
const { encrypt, decrypt } = require('../utils/encryptionUtils');
const { buildAppLink, getAppBaseUrl } = require('../utils/appUrl');
const { normalizeEmail, findUserByEmail } = require('../utils/emailUtils');
const { logAudit, AUDIT_ACTIONS } = require('../services/auditService');
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    console.error('❌ FATAL ERROR: JWT_SECRET environment variable is not set');
    console.error('Generate one with: openssl rand -base64 64');
    process.exit(1);
}

const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 12);

/** Departamento provisional de las altas por invitación hasta que RRHH las asigne. */
const UNASSIGNED_DEPARTMENT = 'Sin asignar';

const notifyAdminsOfPendingUser = async (user) => {
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN', active: true }, select: { id: true } });
    if (!admins.length) return;
    await prisma.notification.createMany({
        data: admins.map(a => ({
            userId: a.id,
            title: 'Nueva alta pendiente de asignar',
            message: `${user.name} se ha registrado. Asígnale departamento, puesto y rol en Usuarios.`,
        })),
    });
};

exports.getProfile = async (req, res) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.userId },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                department: true,
                position: true,
                avatarUrl: true,
                phone: true,
                address: true,
                emergencyContact: true,
                joinDate: true,
                active: true,
                createdAt: true,
                mfaEnabled: true,
                pendingAssignment: true,
            }
        });
        res.json(user && { ...user, mfaSetupRequired: user.role === 'ADMIN' && !user.mfaEnabled && mfaRequiredForAdmin() });
    } catch (error) {
        console.error("Get profile error:", error);
        res.status(500).json({ error: 'Failed to fetch profile' });
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const { phone, address, emergencyContact, avatarUrl, shiftReminderEmail } = req.body;
        // Solo imágenes subidas al propio portal: una URL externa permitiría rastrear a quien vea el avatar
        if (avatarUrl && !/^\/uploads\/public\//.test(avatarUrl)) {
            return res.status(400).json({ error: 'avatarUrl invalido' });
        }
        const user = await prisma.user.update({
            where: { id: req.user.userId },
            data: { 
                phone, 
                address, 
                emergencyContact, 
                ...(avatarUrl && { avatarUrl }),
                ...(shiftReminderEmail !== undefined && { shiftReminderEmail })
            }
        });

        res.json(publicUser(user));
    } catch (error) {
        console.error("Update profile error:", error);
        res.status(500).json({ error: 'Failed to update profile' });
    }
};

exports.changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        const user = await prisma.user.findUnique({
            where: { id: req.user.userId }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const isValid = await bcrypt.compare(currentPassword, user.password);
        if (!isValid) {
            // 403 (no 401): un 401 cierra la sesión en los clientes
            return res.status(403).json({ error: 'La contraseña actual no es correcta', code: 'WRONG_PASSWORD' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 12);
        // Nueva contraseña = se cierran las demás sesiones; este dispositivo recibe una sesión nueva
        const updated = await prisma.user.update({
            where: { id: req.user.userId },
            data: { password: hashedPassword, tokenVersion: { increment: 1 } }
        });
        await logAudit(req.user.userId, AUDIT_ACTIONS.PASSWORD_CHANGED, 'USER', req.user.userId, {}, req);

        return sendSession(req, res, updated);
    } catch (error) {
        console.error("Change password error:", error);
        res.status(500).json({ error: 'Failed to change password' });
    }
};

exports.register = async (req, res) => {
    try {
        // El departamento y el puesto no los elige el empleado: los asigna RRHH tras el alta
        const { name, password, invitationCode } = req.body;
        const email = normalizeEmail(req.body.email);
        // El email de la cuenta técnica de soporte no se puede registrar (daría rol de soporte a quien lo ocupe)
        if (require('../services/supportAccess').isSupportEmail(email)) return res.status(400).json({ error: 'Email no válido' });

        // Verify Invitation Code
        if (!invitationCode) {
            return res.status(400).json({ error: 'Código de invitación requerido' });
        }

        const invite = await prisma.invitationCode.findUnique({
            where: { code: invitationCode }
        });

        if (!invite) {
            return res.status(400).json({ error: 'Código de invitación inválido' });
        }

        if (invite.isUsed) {
            return res.status(400).json({ error: 'Este código de invitación ya ha sido usado' });
        }
        
        // Validar expiración
        if (invite.expiresAt && new Date() > new Date(invite.expiresAt)) {
            return res.status(400).json({ 
                error: 'Código de invitación expirado. Solicita uno nuevo al administrador.' 
            });
        }

        const existingUser = await findUserByEmail(prisma, email);
        if (existingUser) {
            return res.status(400).json({ error: 'El email ya está registrado' });
        }

        // Límite de empleados activos del plan contratado (XYON_PLAN)
        const seatBlock = await require('../services/plan').checkSeats();
        if (seatBlock) return res.status(403).json(seatBlock);

        const hashedPassword = await bcrypt.hash(password, 12);

        // Get default avatar from settings
        const defaultAvatarSetting = await prisma.globalSettings.findUnique({
            where: { key: 'defaultAvatarUrl' }
        });
        // Sin avatar por defecto la interfaz muestra las iniciales (no se envia el nombre a terceros)
        const avatarUrl = defaultAvatarSetting?.value || null;

        // Transaction to ensure User creation and Invite usage happen atomically
        const user = await prisma.$transaction(async (tx) => {
            // Re-verify invite code inside transaction
            const validInvite = await tx.invitationCode.findUnique({
                where: { code: invitationCode }
            });

            if (!validInvite || validInvite.isUsed) {
                throw new Error('INVITE_INVALID'); // Will be caught below
            }

            const newUser = await tx.user.create({
                data: {
                    name,
                    email,
                    password: hashedPassword,
                    department: UNASSIGNED_DEPARTMENT,
                    position: '',
                    role: 'EMPLOYEE',
                    pendingAssignment: true,
                    avatarUrl
                }
            });

            // Atomic claim: only succeeds if nobody used the code in the meantime
            const claimed = await tx.invitationCode.updateMany({
                where: { id: validInvite.id, isUsed: false },
                data: {
                    isUsed: true,
                    usedBy: newUser.email
                }
            });
            if (claimed.count !== 1) throw new Error('INVITE_INVALID');

            return newUser;
        });

        // Aviso a administración para asignar departamento, puesto y rol
        notifyAdminsOfPendingUser(user).catch(e => console.error('Pending-user notification failed:', e.message));

        // Send welcome email (outside transaction)
        try {
            const { sendWelcomeEmail } = require('../services/emailService');
            sendWelcomeEmail(user.email, user.name).catch(console.error);
        } catch (e) {
            console.error('Email service not ready or failed', e);
        }

        return sendSession(req, res, user, 201);
    } catch (error) {
        console.error("Register error:", error);
        res.status(500).json({ error: 'Registration failed' });
    }
};

exports.login = async (req, res) => {
    try {
        const { password } = req.body;
        const email = normalizeEmail(req.body.email);
        const user = await findUserByEmail(prisma, email);

        // Comparar siempre contra un hash para no filtrar la existencia del usuario por timing
        const isValid = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);
        // La auditoría del login no retrasa la respuesta: si el disco de la BD va lento, el INSERT
        // tarda segundos en confirmarse. logAudit nunca lanza (registra el fallo en consola).
        if (!user || !isValid) {
            void logAudit(user ? user.id : null, AUDIT_ACTIONS.LOGIN_FAILED, 'USER', user ? user.id : null, { email: maskEmail(email) }, req);
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        // Solo se revela tras acreditar la contrasena (no permite enumerar cuentas)
        if (user.active === false) {
            return res.status(403).json({ error: 'Account disabled', code: 'ACCOUNT_DISABLED' });
        }

        // Verificación en dos pasos: todavía no hay sesión, solo un token de 5 min para el código
        if (user.mfaEnabled) {
            return res.json({ mfaRequired: true, mfaToken: signMfaChallenge(user) });
        }

        void logAudit(user.id, AUDIT_ACTIONS.LOGIN_SUCCESS, 'USER', user.id, {}, req);
        return sendSession(req, res, user);
    } catch (error) {
        console.error("Login error:", error);
        res.status(500).json({ error: 'Login failed' });
    }
};

/** "daniel@empresa.com" -> "d***@empresa.com" (logs must not carry full addresses). */
const maskEmail = (e) => {
    const [user, domain] = String(e || '').split('@');
    return domain ? `${user.slice(0, 1)}***@${domain}` : '***';
};

exports.forgotPassword = async (req, res) => {
    try {
        if (typeof req.body.email !== 'string' || !req.body.email.trim()) {
            return res.status(400).json({ error: 'Email requerido' });
        }
        const email = normalizeEmail(req.body.email);
        const user = await findUserByEmail(prisma, email);
        const client = describeClient(req);
        console.log(
            `🔐 [PASSWORD RESET REQUEST] email=${maskEmail(email)} existe=${!!user && user.active !== false} ` +
            `ip=${client.ip} navegador="${client.browser}" so="${client.os}" dispositivo="${client.device}" ` +
            `tipo=${client.clientType} ua="${client.userAgent}"`
        );
        if (!user || user.active === false) {
            // Security: Do not reveal if email exists, but simulating success
            return res.json({ message: 'If the email exists, a reset link has been sent.' });
        }

        // Cooldown: no reenviar si el enlace actual tiene menos de 10 minutos (el token
        // caduca a la hora, asi que se infiere la antiguedad desde resetTokenExpiry).
        // Evita bombardeo de emails y que reintentos seguidos invaliden el enlace anterior.
        const RESET_TOKEN_TTL_MS = 3600000;
        const RESEND_COOLDOWN_MS = 10 * 60 * 1000;
        if (user.resetToken && user.resetTokenExpiry &&
            user.resetTokenExpiry.getTime() - Date.now() > RESET_TOKEN_TTL_MS - RESEND_COOLDOWN_MS) {
            console.log(`⏳ [PASSWORD RESET COOLDOWN] email=${maskEmail(email)} ip=${client.ip} — reenvio omitido, el enlace actual es reciente`);
            return res.json({ message: 'If the email exists, a reset link has been sent.' });
        }

        // Todo el trabajo (hash, BD, correo) va en segundo plano: la respuesta es inmediata y igual
        // exista o no el usuario, asi el tiempo de respuesta no delata la cuenta.
        const resetToken = crypto.randomBytes(32).toString('hex');
        const expiry = new Date(Date.now() + 3600000); // 1 hour
        // Dominio real de la app: FRONTEND_URL o, si no esta definido, el de la peticion
        const resetLink = buildAppLink(req, '/reset-password', { token: resetToken, email });
        const baseUrl = getAppBaseUrl(req);
        (async () => {
            const hash = await bcrypt.hash(resetToken, 10);
            await prisma.user.update({
                where: { id: user.id },
                data: { resetToken: hash, resetTokenExpiry: expiry }
            });
            const { sendPasswordResetEmail } = require('../services/emailService');
            await sendPasswordResetEmail(user.email, resetLink, { baseUrl });
        })().catch((err) => console.error('Password reset processing failed:', err.message));

        res.json({ message: 'If the email exists, a reset link has been sent.' });
    } catch (err) {
        console.error("Forgot password error:", err);
        res.status(500).json({ error: 'Error processing request' });
    }
};

exports.resetPassword = async (req, res) => {
    try {
        const { token, newPassword } = req.body;
        if (typeof token !== 'string' || typeof req.body.email !== 'string' || typeof newPassword !== 'string') {
            return res.status(400).json({ error: 'Invalid request' });
        }
        if (newPassword.length < PASSWORD_MIN || newPassword.length > PASSWORD_MAX || !/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/\d/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
            return res.status(400).json({ error: 'La contraseña debe tener al menos 12 caracteres, con mayúsculas, minúsculas, un número y un símbolo' });
        }

        const email = normalizeEmail(req.body.email);
        const user = await findUserByEmail(prisma, email);
        if (!user || !user.resetToken || !user.resetTokenExpiry) {
            return res.status(400).json({ error: 'Invalid or expired token' });
        }

        if (new Date() > user.resetTokenExpiry) {
            return res.status(400).json({ error: 'Token expired' });
        }

        const isValid = await bcrypt.compare(token, user.resetToken);
        if (!isValid) {
            return res.status(400).json({ error: 'Invalid token' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 12);
        await prisma.user.update({
            where: { id: user.id },
            data: {
                password: hashedPassword,
                resetToken: null,
                resetTokenExpiry: null,
                tokenVersion: { increment: 1 } // cierra las sesiones abiertas con la contraseña anterior
            }
        });
        await logAudit(user.id, AUDIT_ACTIONS.PASSWORD_RESET, 'USER', user.id, {}, req);

        const client = describeClient(req);
        console.log(
            `🔐 [PASSWORD RESET DONE] email=${maskEmail(email)} ` +
            `ip=${client.ip} navegador="${client.browser}" so="${client.os}" dispositivo="${client.device}" ` +
            `tipo=${client.clientType} ua="${client.userAgent}"`
        );

        res.json({ message: 'Password reset successfully' });
    } catch (err) {
        console.error("Reset password error:", err);
        res.status(500).json({ error: 'Error resetting password' });
    }
};

// ── Verificación en dos pasos (TOTP) y sesiones ──────────────────────────────

const RECOVERY_CODES = 10;
const cleanRecovery = (code) => String(code).replace(/[^a-z0-9]/gi, '').toLowerCase();
// HMAC con una clave del servidor: una copia de la BD no basta para buscar los códigos por fuerza bruta
const hashRecovery = (code) => crypto.createHmac('sha256', crypto.createHash('sha256').update('xyon:mfa-recovery:' + JWT_SECRET).digest()).update(cleanRecovery(code)).digest('hex');
// Códigos generados antes de usar HMAC (SHA-256 sin clave): se siguen aceptando hasta que se consumen
const legacyHashRecovery = (code) => crypto.createHash('sha256').update(cleanRecovery(code)).digest('hex');
const newRecoveryCodes = () => Array.from({ length: RECOVERY_CODES }, () => {
    const hex = crypto.randomBytes(5).toString('hex'); // 40 bits por código
    return `${hex.slice(0, 5)}-${hex.slice(5)}`;
});

const issuerName = async () => {
    const s = await prisma.globalSettings.findUnique({ where: { key: 'companyName' } });
    return (s && s.value) || 'XyonWork';
};

/**
 * Comprueba un código TOTP o de recuperación; consume el de recuperación y guarda el paso TOTP
 * (anti-replay). Devuelve 'totp' | 'recovery' | null.
 */
const checkSecondFactor = async (user, code) => {
    if (!user.mfaEnabled || !user.mfaSecret) return null;
    const step = totp.verify(decrypt(user.mfaSecret), code, user.mfaLastStep);
    if (step !== null) {
        await prisma.user.update({ where: { id: user.id }, data: { mfaLastStep: step } });
        return 'totp';
    }
    const hashes = JSON.parse(user.mfaRecoveryCodes || '[]');
    let idx = hashes.indexOf(hashRecovery(code));
    if (idx === -1) idx = hashes.indexOf(legacyHashRecovery(code));
    if (String(code || '').replace(/\s/g, '').length >= 10 && idx !== -1) {
        hashes.splice(idx, 1);
        await prisma.user.update({ where: { id: user.id }, data: { mfaRecoveryCodes: JSON.stringify(hashes) } });
        return 'recovery';
    }
    return null;
};

/** POST /api/auth/mfa/verify { mfaToken, code } — segundo paso del login. */
exports.verifyMfaLogin = async (req, res) => {
    try {
        const { mfaToken, code } = req.body || {};
        const challenge = verifyMfaChallenge(mfaToken);
        if (!challenge) return res.status(401).json({ error: 'La verificación ha caducado. Vuelve a iniciar sesión.', code: 'MFA_EXPIRED' });
        const user = await prisma.user.findUnique({ where: { id: String(challenge.sub) } });
        if (!user || user.active === false || (user.tokenVersion || 0) !== (challenge.tv || 0)) {
            return res.status(401).json({ error: 'La verificación ha caducado. Vuelve a iniciar sesión.', code: 'MFA_EXPIRED' });
        }
        const method = await checkSecondFactor(user, code);
        if (!method) {
            await logAudit(user.id, AUDIT_ACTIONS.LOGIN_FAILED, 'USER', user.id, { step: 'mfa' }, req);
            return res.status(400).json({ error: 'Código incorrecto', code: 'MFA_INVALID' });
        }
        await logAudit(user.id, AUDIT_ACTIONS.LOGIN_SUCCESS, 'USER', user.id, { mfa: method }, req);
        const fresh = await prisma.user.findUnique({ where: { id: user.id } });
        return sendSession(req, res, fresh);
    } catch (error) {
        console.error('MFA verify error:', error);
        res.status(500).json({ error: 'Error al verificar el código' });
    }
};

/** GET /api/auth/mfa/status */
exports.mfaStatus = async (req, res) => {
    const u = await prisma.user.findUnique({ where: { id: req.user.userId }, select: { mfaEnabled: true, mfaRecoveryCodes: true, role: true } });
    res.json({
        enabled: !!u.mfaEnabled,
        required: u.role === 'ADMIN' && mfaRequiredForAdmin(),
        recoveryCodesLeft: u.mfaEnabled ? JSON.parse(u.mfaRecoveryCodes || '[]').length : 0,
    });
};

/** POST /api/auth/mfa/setup — nuevo secreto (pendiente hasta confirmarlo con un código). */
exports.mfaSetup = async (req, res) => {
    try {
        const user = await prisma.user.findUnique({ where: { id: req.user.userId }, select: { email: true, mfaEnabled: true } });
        if (user.mfaEnabled) return res.status(400).json({ error: 'La verificación en dos pasos ya está activada' });
        const secret = totp.generateSecret();
        await prisma.user.update({ where: { id: req.user.userId }, data: { mfaPendingSecret: encrypt(secret) } });
        res.setHeader('Cache-Control', 'no-store');
        res.json({ secret, otpauthUri: totp.otpauthUri(await issuerName(), user.email, secret) });
    } catch (error) {
        console.error('MFA setup error:', error);
        res.status(500).json({ error: 'No se pudo iniciar la configuración' });
    }
};

/** POST /api/auth/mfa/enable { code } — confirma el secreto y devuelve los códigos de recuperación (una sola vez). */
exports.mfaEnable = async (req, res) => {
    try {
        const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
        if (user.mfaEnabled) return res.status(400).json({ error: 'La verificación en dos pasos ya está activada' });
        if (!user.mfaPendingSecret) return res.status(400).json({ error: 'Inicia la configuración primero' });
        const secret = decrypt(user.mfaPendingSecret);
        const step = totp.verify(secret, req.body && req.body.code);
        if (step === null) return res.status(400).json({ error: 'Código incorrecto. Comprueba la hora del móvil y vuelve a intentarlo.', code: 'MFA_INVALID' });
        const codes = newRecoveryCodes();
        // Activar MFA cierra las demás sesiones; este dispositivo recibe una nueva
        const updated = await prisma.user.update({
            where: { id: user.id },
            data: {
                mfaEnabled: true, mfaSecret: encrypt(secret), mfaPendingSecret: null, mfaLastStep: step,
                mfaRecoveryCodes: JSON.stringify(codes.map(hashRecovery)), tokenVersion: { increment: 1 },
            },
        });
        await logAudit(user.id, AUDIT_ACTIONS.MFA_ENABLED, 'USER', user.id, {}, req);
        res.setHeader('Cache-Control', 'no-store');
        // sendSession responde con la sesión nueva; los códigos van en la misma respuesta
        const originalJson = res.json.bind(res);
        res.json = (body) => originalJson({ ...body, recoveryCodes: codes });
        return sendSession(req, res, updated);
    } catch (error) {
        console.error('MFA enable error:', error);
        res.status(500).json({ error: 'No se pudo activar la verificación en dos pasos' });
    }
};

/** POST /api/auth/mfa/disable { password, code } — no permitido a ADMIN si es obligatorio. */
exports.mfaDisable = async (req, res) => {
    try {
        const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
        if (!user.mfaEnabled) return res.status(400).json({ error: 'La verificación en dos pasos no está activada' });
        if (user.role === 'ADMIN' && mfaRequiredForAdmin()) {
            return res.status(403).json({ error: 'Los administradores deben mantener la verificación en dos pasos', code: 'MFA_REQUIRED' });
        }
        const { password, code } = req.body || {};
        if (typeof password !== 'string' || !(await bcrypt.compare(password, user.password))) {
            return res.status(403).json({ error: 'Contraseña incorrecta', code: 'WRONG_PASSWORD' });
        }
        if (!(await checkSecondFactor(user, code))) return res.status(400).json({ error: 'Código incorrecto', code: 'MFA_INVALID' });
        const updated = await prisma.user.update({
            where: { id: user.id },
            data: { mfaEnabled: false, mfaSecret: null, mfaPendingSecret: null, mfaRecoveryCodes: null, mfaLastStep: null, tokenVersion: { increment: 1 } },
        });
        await logAudit(user.id, AUDIT_ACTIONS.MFA_DISABLED, 'USER', user.id, {}, req);
        return sendSession(req, res, updated);
    } catch (error) {
        console.error('MFA disable error:', error);
        res.status(500).json({ error: 'No se pudo desactivar' });
    }
};

/** POST /api/auth/logout — borra la cookie de la web (el token de Android caduca o se revoca). */
exports.logout = async (req, res) => {
    clearSessionCookie(res);
    // Clientes con Bearer (Android): la sesion dura hasta que el usuario la cierra, asi que
    // cerrarla invalida el token en el servidor (sube tokenVersion; cierra tambien otras sesiones).
    try {
        const parts = String(req.headers['authorization'] || '').split(' ');
        if (parts.length === 2 && /^Bearer$/i.test(parts[0])) {
            const p = jwt.verify(parts[1], JWT_SECRET, { algorithms: ['HS256'], ignoreExpiration: true });
            if (p && p.userId) {
                await prisma.user.updateMany({ where: { id: String(p.userId), tokenVersion: p.tv || 0 }, data: { tokenVersion: { increment: 1 } } });
            }
        }
    } catch (e) { /* token invalido: nada que revocar */ }
    res.json({ message: 'Sesión cerrada' });
};

/** POST /api/auth/logout-all — cierra la sesión en todos los dispositivos. */
exports.logoutAll = async (req, res) => {
    try {
        await prisma.user.update({ where: { id: req.user.userId }, data: { tokenVersion: { increment: 1 } } });
        await logAudit(req.user.userId, AUDIT_ACTIONS.SESSIONS_REVOKED, 'USER', req.user.userId, { by: 'self' }, req);
        clearSessionCookie(res);
        res.json({ message: 'Sesión cerrada en todos los dispositivos' });
    } catch (error) {
        console.error('Logout all error:', error);
        res.status(500).json({ error: 'No se pudieron cerrar las sesiones' });
    }
};

/**
 * GET /api/users/me/export — todos mis datos en JSON (RGPD art. 15 acceso y art. 20 portabilidad).
 * Incluye perfil, fichajes (con su historial de correcciones), ausencias, nóminas (datos, no PDFs:
 * se descargan aparte con contraseña), notificaciones y accesos a mi cuenta.
 */
exports.exportMyData = async (req, res) => {
    try {
        const id = req.user.userId;
        const [profile, fichajes, history, adjustments, vacations, payrolls, notifications, access] = await Promise.all([
            prisma.user.findUnique({ where: { id } }),
            prisma.fichaje.findMany({ where: { userId: id }, orderBy: { timestamp: 'asc' }, select: { id: true, tipo: true, timestamp: true, workMode: true, latitude: true, longitude: true, createdAt: true } }),
            prisma.fichajeHistory.findMany({ where: { userId: id }, orderBy: { changedAt: 'asc' }, select: { fichajeId: true, operation: true, changedAt: true, reason: true } }),
            prisma.fichajeAdjustment.findMany({ where: { userId: id }, orderBy: { createdAt: 'asc' }, select: { fichajeId: true, originalTimestamp: true, requestedTimestamp: true, reason: true, status: true, rejectionReason: true, createdAt: true } }),
            prisma.vacationRequest.findMany({ where: { userId: id }, orderBy: { startDate: 'asc' } }),
            prisma.payroll.findMany({ where: { userId: id }, orderBy: [{ year: 'asc' }], select: { month: true, year: true, amount: true, status: true, createdAt: true } }),
            prisma.notification.findMany({ where: { userId: id }, orderBy: { date: 'asc' }, select: { title: true, message: true, read: true, date: true } }),
            prisma.auditLog.findMany({ where: { actorId: id, action: { in: ['LOGIN_SUCCESS', 'LOGIN_FAILED', 'PASSWORD_CHANGED', 'PASSWORD_RESET', 'MFA_ENABLED', 'MFA_DISABLED', 'SESSIONS_REVOKED', 'PAYROLL_UNLOCK'] } }, orderBy: { createdAt: 'asc' }, select: { action: true, createdAt: true, ip: true } }),
        ]);
        await logAudit(id, AUDIT_ACTIONS.DATA_EXPORT, 'USER', id, {}, req);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="mis-datos-${new Date().toISOString().slice(0, 10)}.json"`);
        res.setHeader('Cache-Control', 'no-store');
        res.send(JSON.stringify({
            exportedAt: new Date().toISOString(),
            note: 'Copia de tus datos personales (RGPD arts. 15 y 20). Los PDF de nóminas se descargan desde Nóminas.',
            profile: publicUser(profile),
            fichajes,
            correccionesDeFichajes: history,
            solicitudesDeAjuste: adjustments,
            ausencias: vacations.map(v => ({ type: v.type, subtype: v.subtype, startDate: v.startDate, endDate: v.endDate, days: v.days, hours: v.hours, status: v.status, createdAt: v.createdAt, hasJustification: !!v.justificationUrl })),
            nominas: payrolls,
            notificaciones: notifications,
            accesosACuenta: access,
        }, null, 2));
    } catch (error) {
        console.error('Export my data error:', error);
        res.status(500).json({ error: 'No se pudieron exportar tus datos' });
    }
};

