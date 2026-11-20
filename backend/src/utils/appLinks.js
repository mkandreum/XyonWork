/**
 * Digital Asset Links para Android App Links (abrir los enlaces de reset en la app) y para
 * compartir credenciales entre la web y la app (Google Password Manager / Credential Manager).
 *
 * El APK declara el host en AndroidManifest; Android descarga
 * `https://<host>/.well-known/assetlinks.json` y comprueba que la huella SHA-256
 * del certificado de firma coincide. Sin este fichero (o sin la huella configurada)
 * el enlace se abre en el navegador, como hasta ahora.
 *
 * Variables de entorno:
 *  - ANDROID_APP_PACKAGE     paquete(s) separados por comas (def. com.xyon.empleados)
 *  - ANDROID_APP_CERT_SHA256 huella(s) SHA-256 del keystore de release, separadas por
 *                            comas, con o sin ":" (Play Console → App integrity)
 */

const DEFAULT_PACKAGE = 'com.xyon.empleados';

/** "AB:CD:…" / "abcd…" (64 hex) -> "AB:CD:…"; null si no es una huella SHA-256. */
const normalizeFingerprint = (raw) => {
    const hex = String(raw || '').replace(/[^0-9a-f]/gi, '').toUpperCase();
    if (hex.length !== 64) return null;
    return hex.match(/.{2}/g).join(':');
};

/**
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {Array<object>|null} contenido de assetlinks.json, o null si no esta configurado
 */
const buildAssetLinks = (env = process.env) => {
    const packages = [...new Set(
        String(env.ANDROID_APP_PACKAGE || DEFAULT_PACKAGE)
            .split(',')
            .map((p) => p.trim())
            .filter((p) => /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/i.test(p))
    )];
    const fingerprints = [...new Set(
        String(env.ANDROID_APP_CERT_SHA256 || '')
            .split(',')
            .map(normalizeFingerprint)
            .filter(Boolean)
    )];
    if (!packages.length || !fingerprints.length) return null;

    return packages.map((packageName) => ({
        // handle_all_urls: App Links · get_login_creds: compartir credenciales web ↔ app (Play Console)
        relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
        target: {
            namespace: 'android_app',
            package_name: packageName,
            sha256_cert_fingerprints: fingerprints,
        },
    }));
};

module.exports = { buildAssetLinks, normalizeFingerprint, DEFAULT_PACKAGE };
