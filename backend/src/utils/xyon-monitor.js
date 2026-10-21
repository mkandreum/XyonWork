'use strict';
/**
 * Xyon WorkMonitor — Node SDK (CommonJS, no dependencies, Node >= 18).
 * Copy this file into your backend (e.g. src/utils/xyon-monitor.js).
 *
 *   const monitor = require('./utils/xyon-monitor');
 *   monitor.init({
 *     url: process.env.MONITOR_URL,                 // https://monitor.tudominio.com
 *     key: process.env.MONITOR_KEY,                 // project key (manual setup)  …or…
 *     enrollToken: process.env.MONITOR_ENROLL_TOKEN,// shared fleet token: the deployment registers itself
 *     name: 'Cliente Uno', customer: 'Cliente Uno S.L.',
 *     release: '6.0',
 *     store: { get: async () => savedKey, set: async (key) => save(key), instanceId: async () => id },
 *     metrics: async () => ({ users: {...}, push: {...}, backups: {...} }),   // optional heartbeat payload
 *     onActions: async (actions) => { console.log(actions); },  // e.g. 'backup'
 *   });
 *   app.use(monitor.expressErrorHandler());   // AFTER your routes
 *
 * Nothing here ever throws into your app and nothing blocks a request: reporting is fire-and-forget.
 */
const crypto = require('node:crypto');

const state = { url: '', key: '', enrollToken: '', opts: {}, enrolled: false, recent: new Map(), perMinute: { n: 0, reset: 0 }, timer: null, started: false };

const log = (...a) => console.warn('[xyon-monitor]', ...a);
const enabled = () => !!(state.url && state.key);

async function post(path, body, headers = {}) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
        const res = await fetch(`${state.url}/ingest${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
        let data = null;
        try { data = await res.json(); } catch { /* empty */ }
        return { status: res.status, data };
    } catch (e) {
        return { status: 0, data: null, error: e?.message };
    } finally {
        clearTimeout(t);
    }
}

/** Self-registration: asks the monitor for a key using the shared enrollment token. */
async function ensureKey() {
    if (state.key) return true;
    if (!state.url || !state.enrollToken) return false;
    const store = state.opts.store;
    try {
        const saved = store?.get ? await store.get() : null;
        if (saved) { state.key = saved; return true; }
        const instanceId = store?.instanceId ? await store.instanceId() : crypto.randomUUID();
        const r = await post('/v1/enroll', {
            instanceId, name: state.opts.name || process.env.APP_NAME || 'Despliegue', customer: state.opts.customer,
            platform: 'node', repo: state.opts.repo, url: state.opts.publicUrl || process.env.FRONTEND_URL,
        }, { 'x-xyon-enroll': state.enrollToken });
        if (r.status === 201 && r.data?.key) {
            state.key = r.data.key;
            if (store?.set) await store.set(state.key);
            log(`registrado como «${r.data.name}»`);
            return true;
        }
        if (r.status === 409) log('este despliegue ya estaba registrado pero no tiene su clave guardada: rota la clave en el panel o define MONITOR_KEY');
        else if (r.status === 401) log('MONITOR_ENROLL_TOKEN incorrecto');
        else if (r.status) log(`no se pudo registrar (HTTP ${r.status})`);
    } catch (e) {
        log('registro fallido:', e?.message);
    }
    return false;
}

function allowed(fp) {
    const now = Date.now();
    if (state.perMinute.reset < now) state.perMinute = { n: 0, reset: now + 60_000 };
    if (++state.perMinute.n > 60) return false;
    const last = state.recent.get(fp);
    if (last && now - last < 5000) return false; // identical error storm
    state.recent.set(fp, now);
    if (state.recent.size > 200) state.recent.clear();
    return true;
}

// Minimización: un mensaje de error puede traer un email o un token (p. ej. de una consulta o un enlace)
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const TOKEN_RE = /[a-f0-9]{48,}/gi;
const scrub = (s) => (typeof s === 'string' ? s.replace(EMAIL_RE, '[email]').replace(TOKEN_RE, '[token]') : s);

/** Reports one error. `context` may carry route, userId (opaque), etc. */
async function capture(err, context = {}, level = 'error') {
    try {
        if (!(await ensureKey())) return;
        const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : JSON.stringify(err));
        const fp = `${e.name}|${e.message}|${(e.stack || '').split('\n')[1] || ''}`;
        if (!allowed(fp)) return;
        const { userId, ...ctx } = context;
        await post('/v1/event', {
            type: e.name || 'Error', message: scrub(e.message), stack: scrub(e.stack), level, platform: 'node',
            release: state.opts.release, environment: process.env.NODE_ENV, userId, context: ctx,
        }, { 'x-xyon-key': state.key });
    } catch { /* never throw into the app */ }
}

/** Express error middleware: reports 5xx errors, then lets your own handler answer the client. */
function expressErrorHandler() {
    return (err, req, _res, next) => {
        const status = err?.status || err?.statusCode || 500;
        if (status >= 500) capture(err, { route: `${req.method} ${(req.route && req.route.path) || req.path}`, status, userId: req.user?.userId });
        next(err);
    };
}

async function sendHeartbeat() {
    try {
        if (!(await ensureKey()) || !state.opts.metrics) return;
        const m = (await state.opts.metrics()) || {};
        const r = await post('/v1/heartbeat', { release: state.opts.release, environment: process.env.NODE_ENV, uptimeSec: Math.round(process.uptime()), intervalSec: Math.round((state.opts.heartbeatMs || 300000) / 1000), ...m }, { 'x-xyon-key': state.key });
        // Orders queued from the panel (e.g. ['backup']); the app decides what to do with them
        if (r?.data?.actions?.length && typeof state.opts.onActions === 'function') {
            try { await state.opts.onActions(r.data.actions); } catch { /* never throw into the app */ }
        }
    } catch { /* ignore */ }
}

function init(opts = {}) {
    if (state.started) return;
    state.started = true;
    state.opts = opts;
    state.url = String(opts.url || '').replace(/\/+$/, '');
    state.key = opts.key || '';
    state.enrollToken = opts.enrollToken || '';
    if (!state.url || (!state.key && !state.enrollToken)) return; // not configured: completely inert
    process.on('unhandledRejection', (reason) => { capture(reason instanceof Error ? reason : new Error(String(reason)), { source: 'unhandledRejection' }); });
    process.on('uncaughtExceptionMonitor', (err) => { capture(err, { source: 'uncaughtException' }, 'fatal'); });
    const every = opts.heartbeatMs || 300000;
    setTimeout(sendHeartbeat, 15000).unref?.();
    state.timer = setInterval(sendHeartbeat, every);
    state.timer.unref?.();
}

module.exports = { init, capture, expressErrorHandler, sendHeartbeat, isEnabled: enabled };
