// Enlaces publicos de la app (dominio del despliegue), sin base de datos: node --test
const test = require('node:test');
const assert = require('node:assert');

const { getAppBaseUrl, getConfiguredAppUrl, buildAppLink } = require('../src/utils/appUrl');

const withEnv = (vars, fn) => {
    const saved = {};
    for (const k of Object.keys(vars)) { saved[k] = process.env[k]; if (vars[k] === undefined) delete process.env[k]; else process.env[k] = vars[k]; }
    try { return fn(); } finally {
        for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
    }
};

const req = (headers) => ({ headers, secure: false, protocol: 'http' });

test('FRONTEND_URL manda y admite lista separada por comas', () => {
    withEnv({ FRONTEND_URL: 'https://portal.empresa.com/' }, () => {
        assert.strictEqual(getConfiguredAppUrl(), 'https://portal.empresa.com');
        assert.strictEqual(getAppBaseUrl(req({ host: 'interno:3000' })), 'https://portal.empresa.com');
    });
    withEnv({ FRONTEND_URL: 'https://a.example.com, https://b.example.com' }, () => {
        assert.strictEqual(getConfiguredAppUrl(), 'https://a.example.com');
    });
});

test('multidominio: el enlace vuelve al dominio permitido desde el que se pide', () => {
    withEnv({ FRONTEND_URL: 'https://portal.empresa.com,https://empleados.empresa.com' }, () => {
        assert.strictEqual(
            getAppBaseUrl(req({ host: 'app:3000', origin: 'https://empleados.empresa.com' })),
            'https://empleados.empresa.com'
        );
        // Un Origin que no esta permitido no se usa: manda el configurado
        assert.strictEqual(
            getAppBaseUrl(req({ host: 'app:3000', origin: 'https://atacante.example' })),
            'https://portal.empresa.com'
        );
    });
});

test('sin FRONTEND_URL usa el dominio real de la peticion', () => {
    withEnv({ FRONTEND_URL: undefined }, () => {
        const r = req({ host: 'portal.empresa.com', 'x-forwarded-proto': 'https' });
        assert.strictEqual(getAppBaseUrl(r), 'https://portal.empresa.com');
        assert.strictEqual(
            buildAppLink(r, '/reset-password', { token: 'abc123', email: 'user+tag@empresa.com' }),
            'https://portal.empresa.com/reset-password?token=abc123&email=user%2Btag%40empresa.com'
        );
    });
});

test('sin FRONTEND_URL prioriza X-Forwarded-Host cuando hay proxy', () => {
    withEnv({ FRONTEND_URL: undefined }, () => {
        const r = req({ host: 'app:3000', 'x-forwarded-host': 'portal.empresa.com', 'x-forwarded-proto': 'https' });
        assert.strictEqual(getAppBaseUrl(r), 'https://portal.empresa.com');
    });
});

test('desarrollo local: http y localhost', () => {
    withEnv({ FRONTEND_URL: undefined }, () => {
        assert.strictEqual(getAppBaseUrl(req({ host: 'localhost:5173' })), 'http://localhost:5173');
        assert.strictEqual(getAppBaseUrl(req({ host: '127.0.0.1:3000' })), 'http://127.0.0.1:3000');
    });
});

test('FRONTEND_URL invalida se ignora y no se aceptan hosts falsificables', () => {
    withEnv({ FRONTEND_URL: 'javascript:alert(1)' }, () => {
        assert.strictEqual(getConfiguredAppUrl(), null);
        assert.strictEqual(getAppBaseUrl(req({ host: 'portal.empresa.com' })), 'https://portal.empresa.com');
    });
    withEnv({ FRONTEND_URL: undefined }, () => {
        for (const host of ['evil.com/@empresa.com', 'evil.com\r\nX-Injected: 1', 'evil.com/path', '', undefined]) {
            assert.strictEqual(getAppBaseUrl(req({ host })), null, String(host));
        }
        // Sin dominio no se inventa uno: el enlace queda relativo (nunca a un tercero)
        assert.strictEqual(buildAppLink(req({}), '/reset-password'), '/reset-password');
    });
});
