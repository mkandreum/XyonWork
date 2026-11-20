// Digital Asset Links (Android App Links), sin base de datos: node --test
const test = require('node:test');
const assert = require('node:assert');

const { buildAssetLinks, normalizeFingerprint } = require('../src/utils/appLinks');

const SHA = 'AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89';

test('normaliza huellas SHA-256 con o sin separadores', () => {
    assert.strictEqual(normalizeFingerprint(SHA.toLowerCase()), SHA);
    assert.strictEqual(normalizeFingerprint(SHA.replace(/:/g, '')), SHA);
    assert.strictEqual(normalizeFingerprint('no-es-una-huella'), null);
    assert.strictEqual(normalizeFingerprint(SHA.slice(3)), null);
});

test('sin huella configurada no hay assetlinks (el enlace se abre en el navegador)', () => {
    assert.strictEqual(buildAssetLinks({}), null);
    assert.strictEqual(buildAssetLinks({ ANDROID_APP_CERT_SHA256: 'invalida' }), null);
});

test('genera la asociacion para el paquete por defecto', () => {
    const links = buildAssetLinks({ ANDROID_APP_CERT_SHA256: SHA });
    assert.deepStrictEqual(links, [{
        relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
        target: {
            namespace: 'android_app',
            package_name: 'com.xyon.empleados',
            sha256_cert_fingerprints: [SHA],
        },
    }]);
});

test('admite varios paquetes (release + debug) y varias huellas sin duplicados', () => {
    const links = buildAssetLinks({
        ANDROID_APP_PACKAGE: 'com.xyon.empleados, com.xyon.empleados.debug, com.xyon.empleados',
        ANDROID_APP_CERT_SHA256: `${SHA}, ${SHA.replace(/:/g, '').toLowerCase()}`,
    });
    assert.strictEqual(links.length, 2);
    assert.deepStrictEqual(links.map((l) => l.target.package_name), ['com.xyon.empleados', 'com.xyon.empleados.debug']);
    assert.deepStrictEqual(links[0].target.sha256_cert_fingerprints, [SHA]);
});
