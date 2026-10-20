# Agent changelog — XyonWork (web + backend)

Registro de cambios hechos por asistentes, decisiones y verificaciones. Añadir una entrada
por sesión; no borrar las anteriores.

## 2026-10-20 (15) - Copias bajo demanda y métricas completas para XyonWorkMonitor

| Área | Cambio |
|------|--------|
| Métricas | El latido reporta también `plan` (desde `PLAN_NAME`/`XYON_PLAN`), `migrations` (tabla `_prisma_migrations`), `db.sizeBytes` (`pg_database_size`) y `backups` (estado real de restic). `Number()` en los `bigint` para que `JSON.stringify` no reviente |
| Copia bajo demanda | El panel encola `backup` y el SDK lo entrega en `onActions`; la app escribe `/control/request` y el contenedor de copias lo atiende en ≤15 s en vez de esperar 24 h |
| Estado de copias | `xyon-backup.sh` escribe `/control/status.json` tras cada intento (ok, fecha, tamaño del dump, nº de snapshots, error) y espera al siguiente ciclo en tramos de 15 s comprobando la petición |
| Infra | Volumen `control` compartido entre `app` y `backup`; `/control` se crea en la imagen y se chowna a `node` al arrancar. `BACKUP_START_DELAY` configurable por entorno |

Verificación: `node --check`; `bash -n xyon-backup.sh`; compose validado con un parser YAML (3 servicios, volumen `control` en `app` y `backup`). No ejecutado contra Postgres real.

## 2026-10-20 (14) - Monitor centralizado (errores y latido)

| Área | Cambio |
|------|--------|
| SDK | `backend/src/utils/xyon-monitor.js`: cliente del panel XyonWorkMonitor (CommonJS, sin dependencias). Reporta los 5xx del backend, los `uncaughtException`/`unhandledRejection` y manda un latido cada 5 min con usuarios totales/activos y suscripciones push |
| Enganche | `server.js` inicializa el monitor tras `dotenv` y monta `expressErrorHandler()` justo antes del handler global (que sigue respondiendo igual). Sin `MONITOR_URL`/`MONITOR_KEY` queda inerte: no hace ni una petición |
| Config | `backend/.env.example`: `MONITOR_URL`, `MONITOR_KEY` y `APP_NAME` (opcional) |
| Compose | `docker-compose.yaml`: las tres se declaran en el servicio `app`. Coolify solo inyecta lo que el compose referencia, así que sin esta línea las variables no llegan al contenedor |

Verificación: `node --check` en ambos ficheros; SDK probado contra un receptor local (el 5xx llega, el 4xx no, `capture()` manual y latido con métricas llegan). `npm test` del backend no ejecutable en este clon porque falta `backend/node_modules` (`@prisma/client`), previo a este cambio.

## 2026-10-20 (13) — Auditoría de herramientas: turnos de noche, rutas rotas y «Recordar al responsable»

| Área | Cambio |
|------|--------|
| Turnos de noche | `pairSessionsAcrossDays` empareja ENTRADA→SALIDA entre días y reparte las horas por día natural (22:00→06:00 = 2 h + 6 h); `groupFichajesByDay` ya no marca incidencias en los dos días del turno. Un cruce mayor que `OPEN_ENTRY_MAX_HOURS` se trata como salida olvidada. `calculateWorkedHours` ignora salidas sueltas. Web y app: «Turno de ayer», un turno en curso no cuenta como incidencia ni pide «Solicitar salida» |
| Rutas rotas | `PUT /admin/events/:id` (editar evento) no existía en el backend; `DELETE /department-schedules/:department/:name` (borrar horario) llegaba a un controlador que leía `req.params.id` (500). Ambos arreglados; borrado de turno por id devuelve 404 si no existe |
| Recordar al responsable | `POST /fichaje-adjustments/:id/remind` (migración `011_adjustment_reminder.sql`, `lastReminderAt`): avisa a responsables del departamento y administradores, máx. una vez cada 12 h por solicitud. Botón en el detalle del día de web y app |
| Auditoría | `scripts/audit-api-contract.js` (`npm run audit:api [../XyonWorkApp]`) contrasta las llamadas de web y app con `routes.js`: 271 llamadas, 0 sin ruta tras los arreglos. Web: sin botones-icono sin etiqueta, imágenes sin `alt` ni `_blank` sin `rel`; todas las pantallas de empleado y administración cargan sin errores con datos de prueba |
| Web | El panel de administración ya no cae si el estado de migraciones llega con otra forma |

Verificación: 5 ficheros de test del backend en verde (8 tests de fichajes nuevos o ampliados); `tsc`; comprobado en navegador (recordatorio, turno de noche, escritorio y móvil).

## 2026-10-20 (12) — Calendario rediseñado (gestión de fichajes) y enlaces directos

| Área | Cambio |
|------|--------|
| Calendario | Celdas con las horas del día, aviso de incidencia sin resolver (sin ajuste pedido), horas extra en naranja, ausencias/vacaciones/sin fichar con su color, hoy con aro y horas en directo (la entrada abierta cuenta hasta ahora). Leyenda con contadores del mes y resumen: horas totales vs programadas con barra, días trabajados y media/día. Mismo estilo XyonWork (lima, lila, sol, coral, azul) |
| Detalle del día | Sesiones entrada→salida con duración, estado del ajuste («Esperando aprobación del responsable») y total frente a las horas previstas. En móvil es una hoja inferior (portal a `body`, por encima de la barra); en escritorio, el panel lateral |
| Utilidades | `utils/calendarDay.ts` (horas previstas del horario, horas en directo, parejas entrada/salida, incidencias) |
| Fallo | `AuthProvider` cargaba la sesión en un `useEffect`: `ProtectedRoute` veía «sin usuario» en el primer render y redirigía a `/login` y de ahí a Inicio, así que recargar `/calendar` (o abrir un enlace directo) acababa siempre en Inicio. Ahora la sesión se lee en el primer render |

Pendiente: los turnos de noche (entrada un día, salida al siguiente) siguen contando 0 h en el cálculo diario del backend (`calculateWorkedHours` solo empareja dentro del mismo día).

Verificación: `tsc` verde; comprobado en navegador con una API de pruebas (escritorio y móvil).

## 2026-10-20 (11) — Hotfix: 500 al fichar (bloqueo por usuario)

`createFichaje` tomaba el bloqueo por usuario con `$queryRaw` sobre `pg_advisory_xact_lock`, que devuelve `void`: Prisma lanza «Failed to deserialize column of type 'void'» y **todos** los fichajes (web y app) respondían 500. Ahora usa `$executeRaw`. El bloqueo se introdujo en el commit `6ebefce` (entrada 8).

## 2026-10-20 (10) — Caché del móvil: el enlace de reset ya no la borra en cada carga

| Área | Cambio |
|------|--------|
| Causa | El fallback de la SPA (`app.get('*')`, que sirve `/reset-password`, `/login`…) enviaba `Clear-Site-Data: "cache"` en **cada** respuesta HTML: el navegador vaciaba la caché del sitio en cada visita y volvía a bajar JS, CSS y fuentes (muy lento en móvil). Eliminado |
| Copias antiguas | `index.html` referencia `/boot.js?v=__BUILD_VERSION__` (lo sustituye `stamp-version.js` en el prebuild, igual que `/api/version`): una copia vieja de `boot.js` en la caché del móvil ya no se reutiliza, porque cada despliegue cambia la URL. El HTML sigue sin caché y los assets llevan hash, así que nadie tiene que borrar la caché |

Verificación: `npm run build` y `dist/index.html` con `boot.js?v=<versión de /api/version>`.

## 2026-10-20 (9) — Fichajes entre plataformas, turnos de noche y reset lento

| Área | Cambio |
|------|--------|
| Secuencia | `createFichaje` validaba entrada/salida solo con los fichajes de *hoy*: un turno que cruza medianoche no podía fichar la salida. Ahora usa el último fichaje real (`isOpenEntry`: mismo día o ≤ `OPEN_ENTRY_MAX_HOURS`, 16 por defecto). `/fichajes/current` aplica la misma regla; `missingExit` queda para entradas más antiguas |
| Web ↔ app | Un estado desfasado (fichar en web y desfichar en la app) devuelve 409 `SEQUENCE_MISMATCH` con un mensaje claro y el estado real; web y app lo adoptan/releen en el acto |
| Offline | Un fichaje offline reenviado tras perder la respuesta se reconoce (misma hora y tipo) y responde OK en vez de un rechazo con aviso falso |
| Reset de contraseña | Sin timeouts SMTP (2 min conectar, 10 min socket) y con `verify()` previo, `/auth/forgot-password` podía tardar minutos. Timeouts de 8/8/20 s, sin `verify()` y envío en segundo plano |

Verificación: 4 tests nuevos (`backend/test/fichajeOpenEntry.test.js`) en verde; `node --check`. No se pudo compilar Android en este equipo (Gradle: «Unable to establish loopback connection»).

## 2026-10-20 (8) — Auditoría de fichajes: fechas, estado en vivo y ajustes por día

| Área | Cambio |
|------|--------|
| Calendario web | `toISODate()` usaba `toISOString()` (UTC): en España el día local a medianoche caía en el día anterior, así que el calendario marcaba otro día y el panel enseñaba fichajes que no eran. Nuevo `toLocalISODate`/`parseDateOnly` en `utils/dateUtils.ts` y aplicado a calendario, vacaciones, equipos, turnos, filtros de fechas y fichaje manual |
| Ajustes | `AdjustFichajeModal` enviaba `...T09:00:00Z` (UTC): un ajuste a las 09:00 se guardaba a las 11:00. Ahora usa la hora local del navegador y muestra la hora local del fichaje. `calculateNaturalDays` cuenta días de calendario (no horas), sin fallar en el cambio de hora |
| Estado en vivo | `useFichaje` relee estado e historial al volver a la pestaña (`visibilitychange`/`focus`) y tras un error; así un fichaje hecho desde la app no deja el botón web desfasado. En Android, `HomeScreen` refresca en `ON_RESUME` |
| Gestión por día | El panel del día del calendario web permite fichar entrada/salida si es hoy, pedir la salida de una entrada abierta y ajustar cada fichaje. En Android el día seleccionado ya permitía ajustar; se añade “Solicitar salida” (ADD_EXIT) y un acceso “Fichar ahora” para hoy |
| Backend | `missingExit` se calcula con el último fichaje real (una salida posterior ya no genera una solicitud fantasma); bloqueo por usuario al crear fichajes (evita entradas duplicadas); los errores de GPS ya no se silencian por un `catch` genérico; el 500 registra usuario/tipo/código para diagnosticar |
| Ubicación web | El navegador no enviaba latitud/longitud: un departamento con oficina GPS obligatoria no podía fichar desde la web. Ahora la pide en modo oficina (con tiempo límite); en teletrabajo no se envía |

Verificación: `tsc` y `npm run build` verdes; app Android `testDebugUnitTest` (46 tests) y `assembleDebug` verdes; sintaxis del backend.

## 2026-10-20 (7) — El enlace de reset ya no se rompe al cargar (y App Links)

| Área | Cambio |
|------|--------|
| Bug reset | `public/boot.js` comparaba un `ASSET_VERSION` **cableado** (`1773138926`) con `/api/version`, que cambia en cada build: la página se recargaba sola y `ResetPassword` ya había borrado el `?token=` del address bar, así que el enlace acababa en “Enlace roto” o en un bucle de recargas |
| Versión | `scripts/stamp-boot.js` (nuevo `postbuild`) sella `dist/boot.js` con la misma versión de `backend/version.json`; CI falla si falta el placeholder. `public/boot.js` conserva `__BUILD_VERSION__` |
| Token | `boot.js` no recarga en `/reset-password` (el token de un solo uso vive en la URL) y `ResetPassword` conserva token/email en `history.state` al limpiar la URL, de modo que una recarga no rompe el enlace |
| App Links | `GET /.well-known/assetlinks.json` en el backend (`ANDROID_APP_CERT_SHA256`, `ANDROID_APP_PACKAGE`) y filtro de App Link en la app para `https://work.xyoncloud.win/reset-password`; sin huella configurada el enlace sigue abriéndose en el navegador |

Verificación: `npm run build` (tsc + vite + postbuild) y `dist/boot.js` sellado; `node --test` del backend (4 tests nuevos de assetlinks); app Android `assembleDebug` y 46 tests JVM en verde, incluido `DeepLinksTest`. Reproducido en navegador contra `work.xyoncloud.win`: antes acababa en “Enlace roto” tras la recarga automática.

## 2026-10-20 (6) — Enlace de reset siempre en el dominio del despliegue

| Área | Cambio |
|------|--------|
| Reset de contraseña | El enlace del correo se construía con `FRONTEND_URL` y, si faltaba, con el dominio cableado `portalempleado.xyoncloud.win`, así que en instancias con otra URL el botón llevaba a un dominio ajeno. Nuevo `backend/src/utils/appUrl.js`: dominio de `FRONTEND_URL` desde el que se pide (o el primero de la lista) y, si no está definida, el dominio real de la petición (`X-Forwarded-Host`/`Host` + `X-Forwarded-Proto`); sin dominio cableado |
| Enlaces de alta | `POST /admin/users/import` y `/bulk` usan el mismo resolvedor y le pasan la base a la plantilla (también para el logo) |
| Seguridad | El host de la petición se valida (etiquetas DNS/IPv6, sin `@`, `/` ni CRLF). Sin dominio determinable el enlace queda relativo, nunca apunta a un tercero. `FRONTEND_URL` sigue teniendo prioridad porque no depende de cabeceras falsificables |
| Docs | `.env.example` y `docs/API.md` explican la precedencia |

Verificación: `node --check` en los ficheros tocados; 6 tests nuevos (`backend/test/appUrl.test.js`) verdes con `node --test`. `security.test.js` y `plan.test.js` no se pudieron ejecutar en este entorno por falta de `backend/node_modules` (fallo previo, no relacionado).

## 2026-10-20 (5) — Ajustes de fichaje y salida olvidada

| Área | Cambio |
|------|--------|
| Revisión | `/admin/adjustments` y `/manager/adjustments` (antes una página vacía): quién lo pidió, hora original, hora pedida, motivo. Aviso a responsables del departamento y administradores al crear la solicitud; el empleado recibe aviso al aprobarse o rechazarse |
| Salida olvidada | `FichajeAdjustment.kind` (`EDIT` \| `ADD_EXIT`, migración `010_adjustment_kind.sql`). El empleado pulsa «Solicitar salida» en el aviso de la web; al aprobar se crea la SALIDA con origen `MANUAL`, dentro de la cadena de hashes y con entrada de auditoría. Solo mismo día, posterior a la entrada y no futura; si cruza la medianoche, lo registra administración |
| Fichaje manual | Botón «Añadir fichaje» en Fichajes de admin (cualquier persona) y de responsable (su departamento, sin él mismo) sobre `POST /fichajes/manual`: motivo obligatorio, auditado, avisa al empleado |
| Seguridad | Nadie aprueba sus propias solicitudes de ajuste (un responsable lo pide a un administrador) |

Verificación: tsc; backend 13 unitarias; E2E 21 comprobaciones (solicitud, validaciones, duplicado, avisos, permisos por departamento, aprobación, rechazo, autoaprobación, fichaje manual). Sin prueba en navegador de los diálogos nuevos.

## 2026-10-20 (4) — Renombrado a XyonWork

El producto pasa de llamarse XyonEmpleados a **XyonWork** (repos `XyonWork` y `XyonWorkApp`; la web de
venta sigue en `XyonWorkWeb`). Cambia el nombre visible (web, app Android, correos, README, docs,
`package.json`, `rootProject.name`).

**No se ha cambiado a propósito** (romperían instancias ya desplegadas o la compatibilidad):
`applicationId`/`namespace` `com.xyon.empleados` (Google Play no permite cambiarlo sin perder las
actualizaciones), la base de datos `xyonempleados_db`, el contenedor `xyonempleados-db-1`, las rutas
`/var/backups/xyonempleados`, el tag de copias `xyonempleados`, el correo de administración por
defecto `admin@xyonempleados.com` y el identificador de protocolo `product: "xyonempleados"` de
`/api/public/instance` y de los `.xyonbackup`. Los ficheros exportados pasan a llamarse `xyonwork-export-*.xyonbackup`.

## 2026-10-20 (3) — Planes en el producto

`XYON_PLAN` (basico | profesional | empresa) activa módulos y límites; guía en `docs/compliance/18-planes.md`.

| Área | Cambio |
|------|--------|
| Backend | `services/plan.js`, `GET /api/plan`, `requireFeature()` en rutas de nóminas, responsables, ajustes, avisos, push, turnos, importación, plantillas y widgets; límite de empleados activos en registro/alta/importación/reactivación; límite de admins; sin responsables las vacaciones van a RRHH |
| Web | `usePlan`, `PlanGate`, menú y paleta filtrados, pestañas/botones ocultos, listas vacías ante `PLAN_REQUIRED`, contador de plazas en Usuarios |
| App | `PlanViewModel` (`GET /plan`): pestaña Nóminas y herramientas de admin según plan |

Verificación: backend 13 unitarias; E2E con `XYON_PLAN=basico` (nóminas y plantillas 403, alta de responsable 403, límite de plazas 403, vacaciones OK); tsc; Android compila + unitarias.

## 2026-10-20 (2) — Fases 3 a 9, auditoría final

| Área | Cambio |
|------|--------|
| Multiempresa | `/api/public/instance`; Ajustes → App móvil (QR + código); app: conectar por código/dominio/URL/QR |
| Identidad | MFA TOTP obligatorio para ADMIN, `tokenVersion`, cookie HttpOnly + CSRF, límite por cuenta |
| Altas | Registro sin departamento; aviso a admins; `POST /admin/users/:id/assign` |
| Jornada | Oficina/Casa (`workMode`), `FichajeHistory`, cadena de hashes + `/admin/fichajes/integrity`, `TZ=Europe/Madrid`, fichajes sin conexión (`source`), Mi registro |
| Derechos | `/users/me/export`; export completo `.xyonbackup` + `scripts/restore-export.js` |
| Legal | `docs/legal/` (borradores), `/privacidad`, `/cookies`, `/eliminar-cuenta`, ubicación borrada a 30 días |
| Seguridad | CSP `script-src 'self'` (`/boot.js`), justificantes médicos solo RRHH, auditoría de lecturas/informes, dumps de migración cifrados, rotación de logs |
| Operación | `deploy/new-tenant.cjs`, runbook 17, CI (Actions + Trivy + Dependabot), pruebas backend |
| App | Sin conexión (caché inmediata, cola de fichajes), avisos sin Firebase (WorkManager), informes PDF/CSV, mis datos, MFA, Oficina/Casa |

Verificación: tsc + build; backend 8 unitarias; E2E nóminas 18, identidad 33, jornada 14, export 6,
registro/asignación, sin conexión; Android 42 unitarias + lint; revisión visual (MFA obligatorio,
códigos de recuperación —fallo encontrado y corregido—, App móvil, Copias y exportación, Completar
alta, Oficina/Casa, informes PDF, CSP estricta sin violaciones).
No probado: Docker real (servicios backup/db), app en dispositivo físico, API de Coolify.

## 2026-10-20 — Backups, nóminas protegidas, informes y correos

Todo fusionado en `main` (local, sin push). Decisiones ADR-020 a ADR-022 en `docs/compliance/16-decision-log.md`.

### Cambios
| Área | Cambio |
|------|--------|
| Nóminas | `POST /api/payrolls/unlock` + cabecera `X-Payroll-Unlock` (5 min) para `GET /api/files/payrolls/*`, todos los roles. Diálogo en web (`PayrollUnlockDialog`) y Android 7.1. |
| Ficheros | `services/fileVault.js`: AES-256-GCM en reposo para nóminas y justificantes; barrido al arrancar (cifra antiguos, recifra claves viejas, ignora `.gitkeep`). |
| Backups | Servicio `backup` (`backup/`): pg_dump + uploads con restic, offsite S3, retención 7/4/12, healthcheck, `restore`. |
| Informes | `GET /api/fichajes/report` con `from/to` y `format=json`; diálogo de informes (admin y responsable); PDF temático (`utils/attendanceRangeReport.ts`); horas en `REPORT_TIMEZONE`. |
| Correos | Marca de la empresa en cabecera/pie/asunto/remitente; zonas de marca en plantillas guardadas; logs sin variables y con email enmascarado. |

### Verificación
- `npx tsc --noEmit` y `npm run build`: correctos.
- Nóminas: 18 comprobaciones E2E contra el servidor real + PostgreSQL 15 temporal (bloqueo, contraseña
  errónea sin cerrar sesión, token por usuario, admin también, cifrado en disco, auditoría).
- Rotación de clave de ficheros probada (clave derivada de JWT → `ENCRYPTION_KEY`).
- Backups: restic 0.17.3 real con `pg_dump` simulado: copia, incremental, offsite, cifrado,
  fallo de dump, restore con confirmación y copia previa (encontrado y corregido: `latest`
  elegía la copia pre-restore).
- Informes: CSV mensual idéntico byte a byte al anterior; PDF revisado visualmente.
- Correos: los 7 renderizados y revisados; personalización conservada.
- Android: `compileDebugKotlin` + `testDebugUnitTest` correctos.
- **No probado:** Docker real (servicio `backup`, bloque `db`), app Android en dispositivo.

## 2026-10-19 — Cumplimiento: fases 0 y 1

Rama `compliance/fase-0-1`. Contexto y decisiones en `docs/compliance/` (ADR-014 a ADR-019).

### Cambios
| Archivo | Cambio |
|---------|--------|
| `docs/compliance/` | Paquete de cumplimiento traído al repo (antes solo en otra copia local) y revisado contra el código. |
| `index.tsx`, `index.html`, `package.json` | Fuentes Inter / Inter Tight con `@fontsource` (latin + latin-ext); fuera Google Fonts. |
| `backend/src/server.js` | CSP sin Google Fonts ni ui-avatars; cabecera `Permissions-Policy`. |
| `authController.register`, `adminController.processUserImport` | Sin avatar por defecto la UI muestra iniciales (antes ui-avatars.com recibía el nombre). |
| `pages/Profile.tsx`, `components/ProfileModal.tsx` | Usan `Avatar` (iniciales si no hay foto). |
| `backend/prisma/schema.prisma`, `migrations/002_audit_log.sql` | Tabla `AuditLog` append-only (triggers contra UPDATE/DELETE/TRUNCATE); traslado de los `audit_*` de `GlobalSettings`. |
| `backend/src/services/auditService.js` | Escribe/lee `AuditLog`; purga solo ≥365 días dentro de una transacción autorizada. |
| `adminController.getSettings` | Ya no devuelve los registros `audit_*`. |
| `adminController.deleteUser`, `setUserActive`, `updateUser`, `getUsers` | Baja = bloqueo (`deletedAt`), sin borrar fichajes/nóminas; reactivar anula la baja. |
| `migrations/003_user_deleted_at.sql` | Columna `User.deletedAt`; limpia avatares de ui-avatars. |
| `pages/admin/Users.tsx`, `types.ts` | Insignia “Baja”, textos de la baja y botón oculto para usuarios ya dados de baja. |
| `docker-compose.yaml` (db) | La sincronización de contraseña usa un servidor temporal solo por socket local; antes `pg_ctl reload` fallaba como root y `trust` quedaba activo. |
| `backend/src/middleware/validation.js`, `authController.resetPassword` | Política de contraseñas única (12–128, complejidad, mensajes en español). |

### Verificación
- `npx tsc --noEmit` — sin errores. `npm run build` — correcto; el build no contiene
  `fonts.googleapis`, `fonts.gstatic` ni `ui-avatars`.
- Migraciones probadas con PostgreSQL 15 temporal: BD existente (esquema de `main` + datos)
  y BD nueva; segunda ejecución sin cambios pendientes. 21 comprobaciones de datos, triggers,
  purga, `getSettings`, baja y reactivación: todas correctas.
- **No probado:** el bloque `db` de `docker-compose.yaml` en Docker real (no hay Docker en esta
  máquina); YAML y sintaxis `sh` validadas.
- `backend/version.json` revertido tras el build.

## 2026-10-19 — Informes que no descargaban

### Síntomas
- **Admin → Fichajes → Exportar** no hacía nada: el botón no tenía `onClick`.
- **Calendario → Informe** podía quedarse en “Generando…” indefinidamente si el logo de la
  empresa no cargaba (CORS, 404, contenido mixto). El error solo se escribía en consola.
- La firma del PDF se dibujaba desplazada en pantallas donde el canvas se escala.

### Cambios
| Archivo | Cambio |
|---------|--------|
| `pages/admin/Fichajes.tsx` | `handleExport()` descarga el CSV mensual del departamento desde `/fichajes/report`; estado `exporting`, botón deshabilitado sin departamento y toasts de éxito/error. |
| `services/api.ts` | `fichajeService.getAttendanceReport(month, year, { userId?, department? })` devuelve `Blob` y acepta filtros. |
| `utils/attendanceReport.ts` | `loadLogo()` con `onerror` + timeout de 5 s; la firma solo se añade si es un data URL de imagen; fechas inválidas ya no rompen el PDF. |
| `pages/Calendar.tsx` | El modal solo se cierra si el PDF se genera; toast de éxito/error; guarda `useRef` contra doble envío. |
| `components/SignatureModal.tsx` | Coordenadas escaladas al tamaño real del canvas, grosor/extremos de línea y botón bloqueado mientras genera. |

### Verificación
- `npx tsc --noEmit` — sin errores.
- `npm run build` — correcto (Vite, 2725 módulos).
- `backend/version.json` se revirtió tras el build (archivo generado).

### Corrección posterior: faltaban fichajes del mes
- **Admin → Fichajes → “Mes actual”** seguía llamando al endpoint semanal. Ahora usa
  `GET /api/fichajes/department/:dept/month?year=&month=`, nuevo endpoint con la misma
  forma de respuesta que la semana y los mismos permisos (manager: su departamento;
  admin: cualquiera).
- **Calendario del empleado**: `fichajeService.getMonth()` ahora acepta `year` y `month`
  y `loadData()` los envía. Antes, al navegar a otro mes se seguía mostrando el actual.
- Archivos: `backend/src/controllers/fichajeController.js`, `backend/src/routes.js`,
  `services/api.ts`, `pages/admin/Fichajes.tsx`, `pages/Calendar.tsx`.

### Notas
- No se ha tocado el endpoint CSV `/fichajes/report`; ya existía y aplica permisos por rol.
