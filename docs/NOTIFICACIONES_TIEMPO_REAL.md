# Avisos en tiempo real en Android, sin Firebase

## Cómo funciona
```
 backend: createNotification()
        │  guarda en BD y publica en memoria
        ▼
 services/realtime.js ──► GET /api/notifications/stream (Server-Sent Events, HTTPS)
                               ▲  conexión larga, un latido cada 25 s
                               │
 app: RealtimeService (servicio en primer plano, aviso silencioso fijo)
        │  lee eventos, evita duplicados, muestra la notificación del sistema
        ▼
 notificación en el móvil en el momento en que se crea
```
- **Sin servicios de Google:** la app abre una sola conexión HTTPS con el servidor de la empresa; no hay FCM,
  ni Play Services, ni terceros entre el servidor y el móvil (mejor para RGPD: no hay transferencia de metadatos).
- **No se pierde nada:** al reconectar la app envía `Last-Event-ID` y el servidor le reenvía los avisos no
  leídos posteriores. Si la conexión cae, reintenta sola (1 s → 60 s).
- **Respaldo:** el sondeo de WorkManager cada 15 min sigue activo por si el sistema pausa la app. Ambos
  comparten la lista de avisos ya mostrados: nunca sale uno dos veces.
- **Seguridad:** misma autenticación Bearer que el resto de la API; la conexión se cierra sola a los 30 min para
  volver a autenticarse (cambio de contraseña, baja, cierre de sesiones); máximo 5 conexiones por usuario.
- **Control del usuario:** Perfil → «Avisos al instante» (activo por defecto) y atajo a los ajustes de batería.
- **Reinicios:** se reabre tras reiniciar el móvil o actualizar la app.

## Límites honestos
1. **Android puede pausar la app** con la pantalla apagada para ahorrar batería (Doze y ahorro del fabricante).
   Sin la entrega prioritaria de Google es la única forma de que sea "casi inmediato" y no "siempre inmediato".
   Mitigación: el usuario excluye la app del ahorro de batería (hay un atajo en Perfil); algunos fabricantes
   (Xiaomi, Huawei, Oppo...) necesitan además permitir el «inicio automático».
2. **Aviso fijo:** Android obliga a mostrar una notificación silenciosa mientras el servicio está activo.
3. **Una réplica del backend:** las conexiones viven en memoria del proceso. Con varias réplicas hay que poner un
   bus entre ellas (p. ej. `LISTEN/NOTIFY` de PostgreSQL) o afinidad de sesión; mientras tanto vale el sondeo.
4. **Proxy:** debe permitir respuestas largas sin buffering (se envía `X-Accel-Buffering: no`) y un tiempo de
   inactividad mayor de 25 s (Cloudflare: 100 s).
5. **Play Store:** el servicio usa el tipo `specialUse`; hay que declarar el uso en Play Console (conexión
   persistente con el servidor del empleador para avisos laborales).

## Alternativa si se necesita aún más fiabilidad
**UnifiedPush** (estándar abierto, distribuidores como ntfy): la entrega la hace una app distribuidora ya
optimizada por el sistema, sin Google. Exige que cada persona instale el distribuidor, por eso no se ha
puesto por defecto. El servidor ya publica el evento en un único punto (`realtime.publish`), así que añadirlo
sería un segundo destino, no un rediseño.
