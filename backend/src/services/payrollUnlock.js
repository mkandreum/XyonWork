/**
 * Desbloqueo de nominas con la contrasena de la cuenta.
 *
 * POST /api/payrolls/unlock { password } devuelve un token corto (5 min) que el cliente envia en
 * la cabecera X-Payroll-Unlock para descargar ficheros de nominas. Sin el, GET /api/files/payrolls/*
 * responde 403 PAYROLL_LOCKED aunque el JWT de sesion sea valido: robar la sesion no basta.
 *
 * El token se firma con una clave derivada de JWT_SECRET distinta a la de sesion, lleva el id del
 * usuario y un "purpose" propio, asi que no sirve como token de sesion ni para otro usuario.
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const UNLOCK_SECONDS = 5 * 60;
const PURPOSE = 'payroll-unlock';
const HEADER = 'x-payroll-unlock';

const unlockSecret = () => {
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required');
    return crypto.createHmac('sha256', process.env.JWT_SECRET).update('xyon:' + PURPOSE).digest();
};

const issueUnlockToken = (userId) => jwt.sign(
    { sub: String(userId), purpose: PURPOSE },
    unlockSecret(),
    { expiresIn: UNLOCK_SECONDS, algorithm: 'HS256' }
);

/** true si la peticion trae un token de desbloqueo valido para el usuario autenticado. */
const hasValidUnlock = (req) => {
    const token = req.headers[HEADER];
    if (typeof token !== 'string' || !token || !req.user) return false;
    try {
        const payload = jwt.verify(token, unlockSecret(), { algorithms: ['HS256'] });
        return payload.purpose === PURPOSE && payload.sub === String(req.user.userId);
    } catch (e) {
        return false;
    }
};

module.exports = { UNLOCK_SECONDS, issueUnlockToken, hasValidUnlock };
