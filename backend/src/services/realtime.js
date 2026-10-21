/**
 * Avisos en tiempo real sin Firebase: cada app mantiene abierta una conexión HTTPS de larga duración
 * (Server-Sent Events) y el servidor le envía la notificación en el momento en que se crea.
 *
 *  - Un proceso: las conexiones viven en memoria. Con varias réplicas hay que poner delante un bus
 *    (p. ej. LISTEN/NOTIFY de PostgreSQL) o fijar la afinidad de sesión; el sondeo de respaldo de la
 *    app (cada 15 min) cubre el hueco mientras tanto.
 *  - Cada conexión se cierra a los MAX_AGE_MS para volver a autenticarse (cambio de contraseña,
 *    baja, cierre de sesiones...): el cliente reconecta solo.
 *  - Al reconectar con Last-Event-ID se reenvían los avisos no leídos posteriores, así no se pierde
 *    nada mientras la conexión estuvo caída.
 */

const MAX_PER_USER = 5;
const HEARTBEAT_MS = 25 * 1000;
const MAX_AGE_MS = 30 * 60 * 1000;

const subscribers = new Map(); // userId -> Set<{ res, timers }>

const format = (event, data, id) =>
    `${id ? `id: ${id}\n` : ''}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

/** Registra una respuesta SSE ya con sus cabeceras enviadas. Devuelve una función para cerrarla. */
function subscribe(userId, res, { maxAgeMs = MAX_AGE_MS, heartbeatMs = HEARTBEAT_MS } = {}) {
    let set = subscribers.get(userId);
    if (!set) { set = new Set(); subscribers.set(userId, set); }
    // Demasiadas conexiones abiertas (app reinstalada, varios móviles): se cierra la más antigua
    while (set.size >= MAX_PER_USER) {
        const oldest = set.values().next().value;
        oldest.close();
    }

    const entry = { res, close: () => {} };
    const heartbeat = setInterval(() => { try { res.write(': ping\n\n'); } catch { entry.close(); } }, heartbeatMs);
    const maxAge = setTimeout(() => entry.close(), maxAgeMs);
    let closed = false;
    entry.close = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        clearTimeout(maxAge);
        set.delete(entry);
        if (set.size === 0) subscribers.delete(userId);
        try { res.end(); } catch { /* ya cerrada */ }
    };
    set.add(entry);
    res.on('close', entry.close);
    return entry.close;
}

/** Envía un evento a todas las conexiones abiertas de un usuario. Devuelve a cuántas llegó. */
function publish(userId, event, data, id) {
    const set = subscribers.get(userId);
    if (!set) return 0;
    let n = 0;
    for (const entry of [...set]) {
        try { entry.res.write(format(event, data, id)); n++; } catch { entry.close(); }
    }
    return n;
}

const connectionCount = (userId) => (subscribers.get(userId) || new Set()).size;
const closeAll = () => { for (const set of [...subscribers.values()]) for (const e of [...set]) e.close(); };

module.exports = { subscribe, publish, format, connectionCount, closeAll, MAX_PER_USER, MAX_AGE_MS };
