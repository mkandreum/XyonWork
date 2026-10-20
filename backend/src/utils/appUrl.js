/**
 * URL publica de la app: el dominio donde esta desplegada. Se usa para construir los
 * enlaces de los correos (reset de contrasena, invitaciones de alta y logo de plantillas).
 *
 * Prioridad:
 *  1. FRONTEND_URL si esta definida: se usa el dominio de la lista desde el que se hace la
 *     peticion y, si ninguno coincide, el primero.
 *  2. Dominio real de la peticion (X-Forwarded-Host / Host + X-Forwarded-Proto), para que
 *     el enlace apunte al dominio donde se despliega la app aunque el entorno no configure
 *     FRONTEND_URL. No hay ningun dominio cableado.
 *
 * Recomendado: definir FRONTEND_URL en produccion. Es la unica fuente que no depende de
 * cabeceras que el cliente puede falsificar (Host poisoning del enlace de reset).
 */

// Host local de desarrollo: se permite http aunque no haya proxy que informe del esquema.
const LOCAL_HOSTS = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;

// host[:puerto] con etiquetas DNS (o IPv6 entre corchetes). Rechaza CRLF, "/", "@", "%"...
const HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?::\d{1,5})?$|^\[[0-9a-f:.]+\](?::\d{1,5})?$/i;

const firstValue = (value) => String(value || '').split(',')[0].trim();

/** Normaliza una URL absoluta a su origen (`https://dominio`) o null si no es valida. */
const normalizeOrigin = (value) => {
    const raw = firstValue(value).replace(/\/$/, '');
    if (!raw) return null;
    try {
        const url = new URL(raw);
        if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
        if (url.username || url.password) return null;
        return url.origin;
    } catch {
        return null;
    }
};

/** Dominios configurados en el entorno (FRONTEND_URL), normalizados y sin duplicados. */
const getConfiguredAppUrls = () => [...new Set(
    String(process.env.FRONTEND_URL || '')
        .split(',')
        .map((value) => normalizeOrigin(value))
        .filter(Boolean)
)];

/** Primer dominio configurado en el entorno (FRONTEND_URL), si existe. */
const getConfiguredAppUrl = () => getConfiguredAppUrls()[0] || null;

/** Dominio con el que el cliente ha llegado al servidor (Host detras del proxy). */
const getRequestAppUrl = (req) => {
    const headers = req && req.headers;
    if (!headers) return null;

    const host = firstValue(headers['x-forwarded-host'] || headers.host).toLowerCase();
    if (!host || host.length > 260 || !HOST_RE.test(host)) return null;

    const forwardedProto = firstValue(headers['x-forwarded-proto']).toLowerCase();
    let scheme;
    if (forwardedProto === 'http' || forwardedProto === 'https') scheme = forwardedProto;
    else if (LOCAL_HOSTS.test(host)) scheme = 'http';
    else scheme = 'https'; // en produccion la app va por TLS aunque el proxy no informe del esquema

    try {
        return new URL(`${scheme}://${host}`).origin;
    } catch {
        return null;
    }
};

/**
 * URL base de la app para enlaces publicos (sin barra final).
 * @param {import('express').Request} [req]
 * @returns {string|null}
 */
const getAppBaseUrl = (req) => {
    const configured = getConfiguredAppUrls();
    // Multidominio: si el navegador pide desde un dominio permitido, el enlace vuelve a ese
    // mismo dominio (p.ej. portal + dominio propio) en lugar de al primero de la lista.
    const requestOrigin = normalizeOrigin(req && req.headers && req.headers.origin);
    if (requestOrigin && configured.includes(requestOrigin)) return requestOrigin;
    return configured[0] || getRequestAppUrl(req);
};

/**
 * Construye un enlace absoluto a una ruta de la SPA.
 * @param {import('express').Request} req
 * @param {string} pathname - ruta que empieza por "/", p.ej. "/reset-password"
 * @param {Record<string, string>} [query]
 * @returns {string}
 */
const buildAppLink = (req, pathname, query) => {
    const search = query ? `?${new URLSearchParams(query).toString()}` : '';
    return `${getAppBaseUrl(req) || ''}${pathname}${search}`;
};

module.exports = { getAppBaseUrl, getConfiguredAppUrl, getConfiguredAppUrls, buildAppLink };
