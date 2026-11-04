/**
 * Sesiones: JWT de sesión, cookie HttpOnly para la web, token corto del paso MFA y la forma
 * pública del usuario (nunca devolver hashes, tokens ni secretos MFA en las respuestas).
 *
 * - Android y clientes API: token en el cuerpo, se envía como "Authorization: Bearer".
 * - Web (cabecera X-Client: web): cookie HttpOnly + Secure + SameSite=Strict; el token no llega
 *   a JavaScript. Las peticiones que modifican datos con cookie exigen X-Requested-With (CSRF).
 * - tokenVersion: subirla invalida todas las sesiones del usuario (cambio de contraseña, baja…).
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const SESSION_COOKIE = 'xyon_session';
const SESSION_SECONDS = 24 * 60 * 60;
// La app Android mantiene la sesion hasta que el usuario la cierra (el logout la revoca en el servidor)
const APP_SESSION_SECONDS = 365 * 24 * 60 * 60;
const MFA_SECONDS = 5 * 60;

const secret = () => {
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required');
    return process.env.JWT_SECRET;
};
// Clave distinta para el token intermedio del MFA: no sirve como sesión
const mfaSecret = () => crypto.createHmac('sha256', secret()).update('xyon:mfa-challenge').digest();

const signSession = (user, seconds = SESSION_SECONDS) => jwt.sign(
    { userId: user.id, role: user.role, department: user.department, tv: user.tokenVersion || 0 },
    secret(),
    { expiresIn: seconds, algorithm: 'HS256' }
);

const signMfaChallenge = (user) => jwt.sign(
    { sub: user.id, purpose: 'mfa', tv: user.tokenVersion || 0 },
    mfaSecret(),
    { expiresIn: MFA_SECONDS, algorithm: 'HS256' }
);

const verifyMfaChallenge = (token) => {
    try {
        const p = jwt.verify(String(token || ''), mfaSecret(), { algorithms: ['HS256'] });
        return p.purpose === 'mfa' ? p : null;
    } catch (e) {
        return null;
    }
};

const isWebClient = (req) => String(req.headers['x-client'] || '').toLowerCase() === 'web';

const cookieFlags = () => [
    'Path=/api',
    'HttpOnly',
    'SameSite=Strict',
    ...(process.env.NODE_ENV === 'production' ? ['Secure'] : []),
];

const setSessionCookie = (res, token) => {
    res.append('Set-Cookie', [`${SESSION_COOKIE}=${token}`, `Max-Age=${SESSION_SECONDS}`, ...cookieFlags()].join('; '));
};

const clearSessionCookie = (res) => {
    res.append('Set-Cookie', [`${SESSION_COOKIE}=`, 'Max-Age=0', ...cookieFlags()].join('; '));
};

const readSessionCookie = (req) => {
    const header = req.headers.cookie;
    if (!header) return null;
    for (const part of header.split(';')) {
        const [k, ...v] = part.trim().split('=');
        if (k === SESSION_COOKIE) return v.join('=') || null;
    }
    return null;
};

const SENSITIVE = ['password', 'resetToken', 'resetTokenExpiry', 'tokenVersion', 'mfaSecret', 'mfaPendingSecret', 'mfaRecoveryCodes', 'mfaLastStep'];

/** Usuario sin campos sensibles, con mfaEnabled visible. */
const publicUser = (user) => {
    if (!user) return user;
    const out = { ...user };
    for (const k of SENSITIVE) delete out[k];
    return out;
};

const mfaRequiredForAdmin = () => process.env.MFA_REQUIRED_FOR_ADMIN !== 'false';

/**
 * Respuesta de sesión iniciada: web → cookie (sin token en el cuerpo); resto → token.
 * mfaSetupRequired avisa a la interfaz de que un ADMIN debe activar el MFA.
 */
const sendSession = (req, res, user, status = 200) => {
    const web = isWebClient(req);
    const seconds = web ? SESSION_SECONDS : APP_SESSION_SECONDS;
    const token = signSession(user, seconds);
    const body = {
        user: { ...publicUser(user), mfaSetupRequired: user.role === 'ADMIN' && !user.mfaEnabled && mfaRequiredForAdmin() },
        expiresAt: new Date(Date.now() + seconds * 1000).toISOString(),
    };
    if (web) {
        setSessionCookie(res, token);
        return res.status(status).json(body);
    }
    return res.status(status).json({ token, ...body });
};

module.exports = {
    SESSION_COOKIE,
    signSession,
    signMfaChallenge,
    verifyMfaChallenge,
    setSessionCookie,
    clearSessionCookie,
    readSessionCookie,
    isWebClient,
    publicUser,
    sendSession,
    mfaRequiredForAdmin,
};
