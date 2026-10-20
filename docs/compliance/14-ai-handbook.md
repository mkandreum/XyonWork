# 14 — AI Handbook (contexto completo del proyecto)

**Estado:** fuente de contexto para IA/personas · **Fecha:** 2026-10-19
**Uso:** leer antes de proponer o implementar cambios.

Este documento resume todo lo hablado y decidido para que una IA pueda continuar sin
perder contexto. Si hay contradicción, manda el código y los documentos legales firmados.

---

## 1. Producto y repositorios

| Repo | Stack | Rol |
|---|---|---|
| `XyonEmpleados` | React 19 + TS + Vite, Express + Prisma/PostgreSQL, Docker | Web + backend |
| `XyonEmpleadosApp` | Kotlin + Compose + Hilt + Retrofit + DataStore | App Android |

- Web y backend se sirven juntos: el backend sirve el build de Vite en `/public`.
- Android es un cliente separado del mismo API.
- El producto gestiona empleados, fichajes, vacaciones, nóminas, documentos,
  notificaciones, horarios y ajustes.
- Mercado inicial: España/UE, pymes.

## 2. Arquitectura actual (importante)

### Backend
- **Single-tenant por instancia**: no existe `Company` ni `companyId`.
- `User.email` es único global (`backend/prisma/schema.prisma:44`).
- `GlobalSettings` es única para toda la instalación (`schema.prisma:163`).
- JWT HS256, 24 h, con `userId`, `role`, `department`; el middleware relee rol y estado
  desde la BD (`backend/src/middleware/auth.js`).
- Roles: `EMPLOYEE`, `MANAGER`, `ADMIN`.
- Archivos privados en `uploads/private` (nóminas, justificantes) y públicos en
  `uploads/public` (logos, avatares).
- El frontend usa `/api` relativo (`services/api.ts:6`), por lo que **funciona bajo
  cualquier subdominio**.
- Docker Compose: `app` + `db` PostgreSQL; migraciones automáticas con backup previo.

### Android
- `API_BASE_URL` se fija en compilación (`app/build.gradle.kts:27`).
- Valor actual por defecto: `https://work.xyoncloud.win/api/`.
- Retrofit se construye una vez con esa URL (`data/Network.kt:64`).
- Hay comprobaciones de host fijas para adjuntar el token y validar URLs de archivos
  (`Network.kt:44`, `ContentScreens.kt:51`, `AdminKit.kt:179`).
- Login solo pide email y contraseña (`ui/AuthScreens.kt:112`).
- Token cifrado en Keystore (`data/Storage.kt`).
- HTTPS only, sin logging interceptor, backup deshabilitado.

**Conclusión:** para multiempresa, la web no necesita cambios; Android sí necesita URL
dinámica y onboarding de empresa.

## 3. Decisiones tomadas

| ID | Decisión |
|---|---|
| D-001 | Una instancia + una base de datos por empresa en Coolify |
| D-002 | El dominio asignado es el identificador de empresa |
| D-003 | Dominio raíz `xyonwork.com`; entrada corta `acme` → `acme.xyonwork.com` |
| D-004 | También se acepta dominio completo (`rrhh.acme.com`) |
| D-005 | Nombre visible = `companyName` de `/api/public/logo`; fallback al dominio |
| D-006 | Onboarding Android con código/dominio, URL o QR |
| D-007 | Verificar servidor y mostrar empresa antes de enviar credenciales |
| D-008 | Guardar URL base en DataStore; “Cambiar empresa” borra sesión y URL |
| D-009 | Usuarios actuales mantienen `work.xyoncloud.win` por defecto |
| D-010 | Backup real: BD + `uploads`, cifrado, local + offsite; ZIP es export |
| D-011 | No implementar multitenencia pooled ahora |
| D-012 | Revisión legal y DPO antes de vender |
| D-013 | No usar datos de clientes para fines propios |
| D-014 | Documentación en `docs/compliance/`; código manda sobre docs |

> Los `D-xxx` son un resumen y **no coinciden** con los `ADR-xxx` de `16-decision-log.md`,
> que es la referencia canónica. Decisiones nuevas (2026-10-19, v0.3): ADR-014 baja = bloqueo;
> ADR-015 endpoint `/api/public/instance`; ADR-016 jornada incremental; ADR-017 ZIP tras MFA;
> ADR-018 backup con contenedor pg_dump + restic; ADR-019 cookie `HttpOnly` + Bearer en Android;
> ADR-020 contraseña para nóminas; ADR-021 ficheros cifrados; ADR-022 zona horaria de informes.

## 4. Diseño Android multiempresa (aprobado, no implementado)

### Flujo

1. Primera apertura o “Cambiar empresa”.
2. Pantalla “Conecta con tu empresa”:
   - **Código/dominio**: `acme` o `acme.xyonwork.com`.
   - **URL completa**: `https://rrhh.acme.com` o `.../api/`.
   - **QR**: URL canónica.
3. Normalizar:
   - minúsculas, sin espacios, sin protocolo, sin barra final;
   - si no hay punto → añadir `.xyonwork.com`;
   - si hay punto → usar como dominio completo;
   - exigir HTTPS;
   - validar etiquetas DNS.
4. Verificar `GET /api/public/logo`:
   - devuelve `companyName`, `logoUrl`, `departments`;
   - mostrar empresa/logo/dominio;
   - confirmación explícita.
5. Guardar `baseUrl`, `companyName`, `logoUrl` en DataStore.
6. Login normal contra esa base.
7. “Cambiar empresa” borra token, caché y URL.

### Cambios técnicos necesarios

- Sustituir `BuildConfig.API_BASE_URL` por una URL de runtime.
- Recrear Retrofit/OkHttp al cambiar de servidor o usar un cliente dinámico.
- Token solo al host actual.
- Validación de URLs de archivos contra el host actual.
- DataStore con `serverBaseUrl`, `companyName`, `logoUrl`.
- Pantalla de onboarding + QR (CameraX/ML Kit o ZXing).
- Deep link/universal link con fallback web.
- Validar host y confirmar antes de credenciales.
- Tests de normalización, validación y cambio de servidor.

### Seguridad

- HTTPS obligatorio; nunca HTTP.
- No enviar credenciales antes de verificar el servidor.
- Mostrar dominio real; no confiar solo en el logo.
- Confirmar hosts fuera de `*.xyonwork.com`.
- Subdominios reservados: `app`, `api`, `admin`, `www`, `status`, etc.
- Wildcard TLS para `*.xyonwork.com`; certificado individual para dominios propios.
- No guardar secretos en el QR.
- Compatibilidad con usuarios actuales.

## 5. Backups (diseño aprobado)

### Capas

1. **Backup automático**: BD + `uploads`, cifrado, local + offsite.
2. **Export lógico**: ZIP desde admin para migración/portabilidad.
3. **Snapshot/DR**: VM/volumen para recuperación rápida.

### Herramientas

- PostgreSQL: `pg_dump -Fc` o `pgBackRest` (PITR).
- Archivos: `restic`/`borg`.
- Offsite: S3/B2/MinIO con object lock.
- Monitorización: Healthchecks/Uptime Kuma.
- Programación: systemd timer o contenedor backup, no cron dentro de la app.

### Reglas

- Cifrado en tránsito y reposo.
- Claves por cliente; escrow decidido.
- Backup de secretos separado: `ENCRYPTION_KEY`, `JWT_SECRET`, VAPID.
- Restore probado y documentado.
- Retención: 7 diarios, 4 semanales, 12 mensuales + legal.
- ZIP: BD + `uploads` + manifest + checksums; cifrado; auditoría; temporal.
- Central opcional: solo cifrado; claves fuera.
- Nunca copiar el data dir de Postgres en caliente.

### Estado actual

- `scripts/backup.sh`: solo BD, nombre fijo, 7 días.
- `scripts/restore.sh`: solo BD.
- No hay backup de `uploads`, cifrado, offsite ni restore probado.
- `uploads/backups` son copias pre-migración, no estrategia completa.

## 6. Legal: invariantes

- Cliente = responsable; Xyon = encargado (SaaS).
- DPA obligatorio por cliente.
- RoPA y política de retención.
- DPIA de geolocalización y salud.
- Registro de jornada: 4 años, acceso trabajador/representantes/inspección, fiable,
  correcciones trazables.
- Derechos: acceso, rectificación, supresión, limitación, portabilidad, oposición.
- Brechas: encargado → cliente sin dilación; cliente → AEPD 72 h si riesgo.
- LSSI: aviso legal, cookies, términos.
- Transferencias: DPA/SCC; self-host Google Fonts y avatares.
- Google Play: privacidad, Data Safety, permisos, borrado de cuenta.
- No usar datos de clientes para fines propios.
- Revisión por abogado/a y DPO antes de vender.

## 7. Seguridad: invariantes

- MFA para `ADMIN` y soporte.
- Revocación de sesión y lista de dispositivos.
- Auditoría append-only; no `GlobalSettings`.
- Backups cifrados y restore probado.
- Antivirus en subidas.
- CSP sin `unsafe-inline` o justificación.
- Rate limit por cuenta.
- Verificación de email.
- Escaneo de dependencias/imágenes.
- SAST/DAST/pentest.
- Gestión de secretos/rotación.
- Logs con retención y sin PII innecesaria.
- DLP/control de exportaciones.
- HTTPS, HSTS, CORS cerrado, `nosniff`, `frameAncestors`.
- Android: Keystore, HTTPS, sin logs, backup off, Play Integrity (futuro).

## 8. Estado del proyecto

### Implementado
- Fase 1 (2026-10-19): fuentes y avatares sin terceros, `AuditLog` append-only, baja de
  usuario sin borrado, arranque de PostgreSQL sin `trust` por red, `Permissions-Policy`,
  política de contraseñas unificada.
- 2026-10-20 (2): multiempresa (código/URL/QR), MFA y sesiones, altas pendientes de asignar,
  Oficina/Casa, historial e integridad del registro de jornada, export cifrado y mis datos,
  borradores legales, alta de clientes, CI, app sin conexión y avisos sin Firebase.
- 2026-10-20: backups cifrados con restic (servicio `backup`), nóminas con contraseña y
  ficheros privados cifrados (ADR-020/021), informes PDF/CSV por rango (ADR-022), correos con
  la marca de la empresa.
- Producto web/backend/Android funcional.
- Roles, fichajes, nóminas, vacaciones, documentos, notificaciones.
- Controles de seguridad descritos en `04-security-baseline.md`.
- Migraciones automáticas con backup previo.
- Documentación de compliance en `docs/compliance/`.

### No implementado (ver 19-auditoria-final.md §4)
- Firma de DPA, datos societarios, DPIA del cliente, Data Safety en Play Console.
- Verificación de email, contraseñas filtradas, antivirus de subidas, Play Integrity, pinning.
- Cierre mensual con acuse, purga al vencer la retención, rol de representantes.
- Automatización por API de Coolify; pentest externo.

## 9. Mapa de código

| Área | Archivos |
|---|---|
| Rutas/guards web | `App.tsx` |
| API client web | `services/api.ts` |
| Auth backend | `backend/src/controllers/authController.js`, `middleware/auth.js` |
| Rutas backend | `backend/src/routes.js` |
| Prisma | `backend/prisma/schema.prisma`, `backend/prisma/migrations` |
| Fichajes | `backend/src/controllers/fichajeController.js`, `fichajeAdminController.js` |
| Nóminas | `backend/src/controllers/payrollController.js` |
| Archivos | `backend/src/controllers/fileController.js`, `uploadController.js` |
| Auditoría | `backend/src/services/auditService.js` |
| Backups | `scripts/backup.sh`, `scripts/restore.sh`, `backend/prisma/runMigrations.js` |
| Docker | `Dockerfile`, `docker-compose.yaml` |
| Android red | `XyonEmpleadosApp/app/src/main/java/com/xyon/empleados/data/Network.kt` |
| Android storage | `.../data/Storage.kt` |
| Android login | `.../ui/AuthScreens.kt` |
| Android API | `.../data/Api.kt`, `.../data/admin/AdminApi.kt` |
| Android build | `XyonEmpleadosApp/app/build.gradle.kts` |

## 10. Fases de implementación

1. **Legal**: DPA, RoPA, retención, DPIA, avisos, términos.
2. **Jornada/seguridad**: `TimeEvent`, auditoría, MFA, sesiones, derechos.
3. **Backups**: cifrado, offsite, restore, monitorización.
4. **Android multiempresa**: URL runtime, onboarding, QR.
5. **Coolify**: automatización, TLS, dominios, backups por tenant.
6. **Comercial**: trust center, Play Data Safety, SLA, facturación.
7. **Escala**: SSO, ISO/SOC 2, pentest, DLP.

Ver `12-roadmap.md` y `15-implementation-plan.md`.

## 11. Reglas para la IA

- No implementar sin autorización explícita del usuario.
- Leer `README.md`, `00`, `01`, `02`, `04`, `10` antes de tocar código.
- No afirmar cumplimiento legal sin evidencia.
- No incluir secretos ni datos reales.
- No debilitar HTTPS, cifrado, autorización, auditoría o backups.
- Citar `ruta:línea`.
- Actualizar docs y hallazgos al cambiar código.
- Mantener compatibilidad con usuarios actuales.
- Verificar con `npx tsc --noEmit`, `npm run build`, `./gradlew assembleDebug`,
  `./gradlew testDebugUnitTest`, `./gradlew lintDebug`.
- Responder en español; identificadores en inglés.
- Si hay duda legal, marcar `Pendiente de revisión legal`.

## 12. Preguntas abiertas

1. Sociedad, NIF, domicilio y datos LSSI.
2. Hosting/backups/SMTP: proveedor y región.
3. ¿Dominio propio/on-premise desde el primer cliente?
4. ¿Quién custodia claves de backup?
5. ¿MFA obligatorio para todos los admins?
6. ¿Se añadirá FCM, pagos, analítica o IA?
7. ¿Retención de nóminas por convenio?
8. ¿DPO externo y abogado/a?
9. ¿Se venderá a enterprise o solo pymes al inicio?
10. ¿Qué SLA y seguro?

## 13. Glosario

- **Responsable**: decide fines y medios.
- **Encargado**: trata por cuenta del responsable.
- **DPA**: contrato de encargado.
- **RoPA**: registro de actividades.
- **DPIA**: evaluación de impacto.
- **PITR**: recuperación a un punto en el tiempo.
- **RPO/RTO**: pérdida máxima de datos / tiempo de recuperación.
- **Object lock**: almacenamiento inmutable.
- **Tenant**: empresa cliente/instancia.

## 14. Fuente de verdad

1. Código y configuración real.
2. Contratos y documentos legales firmados.
3. Este handbook y `docs/compliance/`.
4. Conversaciones y decisiones informales (solo si están registradas aquí).
