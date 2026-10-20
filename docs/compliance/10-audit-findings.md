# 10 — Auditoría inicial de cumplimiento y seguridad

**Fecha:** 2026-10-19 · **Tipo:** revisión documental y de código de alto nivel
**Alcance:** `XyonEmpleados` (web/backend) y `XyonEmpleadosApp` (Android)
**Excluido:** penetración, infraestructura real, DNS/TLS, Coolify, backups desplegados,
configuración del host, revisión legal formal.

> Esta auditoría no certifica cumplimiento. Marca el punto de partida y las acciones
> necesarias. La severidad combina riesgo legal, seguridad y continuidad.

## Resumen

| Severidad | Nº |
|---|---|
| P0 / Crítica | 20 |
| P1 / Alta | 35 |
| P2 / Media | 14 |
| P3 / Baja | 12 |
| **Total** | **82** |

> Revisión 2026-10-19 (v0.3): +4 hallazgos encontrados al implementar la fase 1
> (SEC-051 a SEC-054). v0.4 (2026-10-20): SEC-055 a SEC-058. v0.5 (auditoría final): SEC-059 a SEC-064. Ver también *Lectura de prioridades*.

## P0 — Bloqueantes para comercializar

| ID | Hallazgo | Evidencia | Riesgo | Recomendación | Estado |
|---|---|---|---|---|---|
| LEG-001 | No existen DPA, avisos de privacidad, términos ni política de cookies | Repositorio sin `docs/legal` ni textos públicos | Venta ilegal; cliente sin base contractual | Redactar y revisar con abogado/a; publicar — Borradores en docs/legal/ (DPA, avisos, términos, cookies) y páginas /privacidad y /cookies; falta revisión legal y firma | `Parcial` |
| LEG-002 | No hay RoPA ni política de retención | No existe documento | Incumplimiento art. 30; datos eternos | Aprobar `02-data-map-ropa.md` y retención — 02-data-map-ropa.md y plantilla RoPA; falta aprobación | `Parcial` |
| LEG-003 | No hay DPIA de geolocalización ni salud | `Fichaje` guarda lat/long; justificantes médicos | Tratamiento de alto riesgo sin evaluación | DPIA + medidas + consulta — Plantilla DPIA; geolocalización minimizada (30 días, nunca en teletrabajo) y salud restringida; falta DPIA firmada por cliente | `Parcial` |
| LEG-004 | Registro de jornada incompleto | Sin acceso trabajador/representantes, sin retención 4 años, sin inmutabilidad | Sanción laboral; prueba no fiable | Ver `05-registro-horario.md` — Historial inalterable, cadena de integridad, acceso del trabajador (Mi registro), hora local, teletrabajo, 4 años sin borrado; falta cierre mensual con acuse y acceso directo de representantes | `Parcial` |
| LEG-005 | Borrado de usuario en cascada | `adminController.js:187`; `onDelete: Cascade` en `schema.prisma` | Destruye fichajes/nóminas con retención legal | Bloqueo/anonimización, no borrado físico — Baja = bloqueo (`active=false`, `deletedAt`), se borran datos opcionales y se conservan fichajes/nóminas (`adminController.deleteUser`, `003_user_deleted_at.sql`). Falta la purga automática al vencer la retención — Baja = bloqueo; falta purga automática al vencer la retención (decisión del cliente) | `Parcial` |
| LEG-006 | No hay herramientas de derechos | Sin export/borrado/rectificación por interesado | Incumplimiento arts. 15–20 | Implementar procedimiento y endpoints — Descargar mis datos (JSON, arts. 15/20), historial de correcciones, solicitud de ajustes, baja con conservación legal | `Resuelto` (2026-10-20) |
| LEG-007 | No hay proceso de brechas | Sin runbook ni registro | Incumplimiento 72 h; mala respuesta | Aprobar `07-incident-response.md` — 07-incident-response.md + plantilla; falta designar responsables y simulacro | `Parcial` |
| LEG-008 | No hay DPA/SCC con proveedores | Hosting/SMTP/backups sin contrato | Transferencias y encargados sin regular | Ver `08-vendors-subprocessors.md` — 07-subencargados.md (borrador); faltan DPA firmados con proveedores | `Parcial` |
| LEG-009 | Google Fonts y ui-avatars.com envían datos a terceros | `index.html:11-13`; `authController.js:139` | Transferencia internacional; fuga de nombre/IP | Self-host/generación local — Fuentes con `@fontsource` (`index.tsx`); avatares por iniciales; CSP sin terceros; `003_user_deleted_at.sql` limpia URLs antiguas | `Resuelto` (2026-10-19, rama `compliance/fase-0-1`) |
| LEG-010 | Datos de salud sin restricción específica | `VacationRequest.justificationUrl`; UI `SICK_LEAVE`/`MEDICAL_LEAVE` | Acceso excesivo; riesgo art. 9 | Minimizar, restringir, DPIA, retención — Justificantes cifrados en reposo; faltan minimización, retención y DPIA — Justificantes cifrados; los médicos solo los ven la persona y RRHH; aperturas auditadas; falta DPIA y plazo de conservación | `Parcial` |
| LEG-011 | Geolocalización sin base/proporcionalidad documentada | `schema.prisma:220-222`; `fichajeController.js:123-125` | Vigilancia desproporcionada | Hacer opcional, justificar, DPIA — Ubicación solo en oficina, borrada a los 30 días; nunca en teletrabajo; falta DPIA | `Parcial` |
| LEG-012 | No hay aviso legal/LSSI ni datos de sociedad | Sin web legal | Incumplimiento LSSI | Publicar aviso legal — Borrador 05-aviso-legal-lssi.md; faltan datos societarios | `Parcial` |
| LEG-013 | No hay contrato de servicio/SLA/salida | Sin documentos | Riesgo comercial y de responsabilidad | Redactar términos, SLA y plan de salida — Borrador 06-condiciones-servicio-sla.md | `Parcial` |
| SEC-001 | Sin MFA para administradores | No hay TOTP/WebAuthn | Compromiso total con una contraseña | MFA obligatorio para ADMIN/soporte — TOTP obligatorio para ADMIN (web y app), códigos de recuperación | `Resuelto` (2026-10-20) |
| SEC-002 | JWT web en `localStorage` | `services/api.ts:129`; `index.html:73` | Robo de sesión por XSS | Cookie `HttpOnly`/`SameSite` o mitigación equivalente — Cookie HttpOnly + SameSite=Strict + Secure y cabecera anti-CSRF; Android con Bearer | `Resuelto` (2026-10-20) |
| SEC-003 | Auditoría mutable en `GlobalSettings` | `auditService.js:82-99` | No sirve como prueba; se puede borrar | Tabla `AuditLog` append-only — Tabla `AuditLog` con triggers que impiden UPDATE/DELETE/TRUNCATE (`002_audit_log.sql`); purga solo ≥365 días por `cleanOldAuditLogs`. Falta hash encadenado si se exige integridad criptográfica | `Resuelto` (2026-10-19, rama `compliance/fase-0-1`) |
| SEC-004 | Backups sin cifrado/offsite ni restore probado | `scripts/backup.sh`; sin `uploads` | Pérdida total por ransomware/fallo | Ver `06-backup-dr.md` — Servicio `backup` (restic) con BD + uploads cifrados, offsite configurable, retención y restore; falta simulacro en Docker real y object lock | `Parcial` |
| SEC-005 | Sin revocación de sesión/refresh | JWT 24 h; sin lista de dispositivos | Token robado válido hasta 24 h | Revocación y rotación — tokenVersion: cerrar todas las sesiones, revocación por admin, al cambiar contraseña o dar de baja | `Resuelto` (2026-10-20) |
| SEC-051 | El modo `trust` de PostgreSQL podía quedar activo toda la vida del contenedor | `docker-compose.yaml` (servicio `db`): `pg_ctl reload` se ejecutaba como root y `pg_ctl` se niega a correr como root, así que la regla `host all all all trust` seguía cargada | Cualquier contenedor en la red de Docker entraba a la BD sin contraseña | Servidor temporal solo por socket local (`listen_addresses=''`), parada por señal y arranque normal | `Resuelto` (2026-10-19, rama `compliance/fase-0-1`) |

## P1 — Alto

| ID | Hallazgo | Evidencia | Riesgo | Recomendación | Estado |
|---|---|---|---|---|---|
| SEC-006 | Sin bloqueo por cuenta; rate limit solo IP | `server.js` authLimiter | Fuerza bruta distribuida | Límite por cuenta + backoff — Límite por cuenta (10 fallos/15 min) además del límite por IP | `Resuelto` (2026-10-20) |
| SEC-007 | Sin verificación de email | Registro/login | Cuentas con emails ajenos | Verificación de email | `No cumple` |
| SEC-008 | Sin comprobación de contraseñas filtradas | Login/registro | Credenciales débiles/reutilizadas | HIBP o política | `No cumple` |
| SEC-009 | CSP con `unsafe-inline` | `server.js` CSP | XSS mitigado parcialmente | Nonces/hashes — script-src 'self' (arranque en /boot.js); style-src mantiene 'unsafe-inline' por estilos de React | `Parcial` |
| SEC-010 | Rate limiting en memoria | `express-rate-limit` | Se reinicia y no escala | Redis/central | `Parcial` |
| SEC-011 | Sin antivirus en subidas | `uploadController` | Malware en documentos | ClamAV/escaneo asíncrono | `No cumple` |
| SEC-012 | Sin cifrado en reposo verificado | Host/volumen | Acceso al disco | Cifrado de volumen/BD — Nóminas y justificantes cifrados con AES-256-GCM (`services/fileVault.js`, 2026-10-20); BD y volumen del host sin verificar | `Parcial` |
| SEC-013 | Hack `pg_hba trust` en compose | `docker-compose.yaml` db | Ventana de confianza | Eliminar el hack — Corregido: ver SEC-051 | `Resuelto` (2026-10-19, rama `compliance/fase-0-1`) |
| SEC-014 | Sin escaneo de dependencias/imágenes en CI | Sin `.github` | Vulnerabilidades no detectadas | CI con `npm audit`, Trivy, Dependabot — GitHub Actions: tsc, build, pruebas, npm audit de producción, Trivy; Dependabot | `Resuelto` (2026-10-20) |
| SEC-015 | Sin SAST/DAST/pentest | Sin evidencia | Fallos no detectados | SAST + pentest anual — Trivy (fs) en CI; falta DAST y pentest externo | `Parcial` |
| SEC-016 | Sin MFA/SSO para soporte | Sin control | Acceso interno excesivo | MFA + least privilege — El soporte entra como ADMIN: MFA obligatorio y auditoría; sin SSO | `Parcial` |
| SEC-017 | Sin auditoría de lecturas/descargas de justificantes | `fileController.js` | Acceso no trazado | Auditar accesos a documentos — Desbloqueo de nóminas auditado (PAYROLL_UNLOCK/_FAILED); faltan lecturas de justificantes — Aperturas de justificantes y descargas de informes auditadas | `Resuelto` (2026-10-20) |
| SEC-018 | Logs sin retención/centralización | Morgan | Sin forense | SIEM/log management — Rotación de logs en Docker (5×10 MB); falta centralización | `Parcial` |
| SEC-019 | Sin DLP/control de extracción | Export/descargas | Fuga de nóminas | DLP, marcas, límites | `No cumple` |
| SEC-020 | Secretos en variables sin gestor/rotación | `.env` | Fuga/rotación manual | Gestor de secretos | `Parcial` |
| SEC-021 | Sin revisión de accesos | Sin proceso | Privilegios acumulados | Revisión trimestral | `No cumple` |
| SEC-022 | Sin formación/concienciación | Sin plan | Phishing/errores | Formación anual | `No cumple` |
| SEC-023 | Sin gestión de cambios | Sin proceso | Regresiones/errores | Change management | `No cumple` |
| SEC-024 | Android sin integridad/root detection | Sin Play Integrity | App manipulada | Play Integrity | `No cumple` |
| SEC-025 | Sin Data Safety/privacidad Play | No publicado | Rechazo/suspensión | Completar Play Console — Respuestas en docs/legal/09-google-play-data-safety.md y página /eliminar-cuenta | `Parcial` |
| SEC-026 | Sin política de actualizaciones Android | Sin documento | Versiones inseguras | Soporte y mínimos | `No cumple` |
| SEC-027 | Sin DMARC/SPF/DKIM documentado | Email | Suplantación/phishing | Configurar y monitorizar | `Pendiente` |
| SEC-028 | Sin WAF/DDoS documentado | Infra | Abuso | Cloudflare/WAF | `No evaluado` |
| SEC-029 | Sin plan de continuidad/DR | Sin documento | Caída prolongada | BCP/DR — 06-backup-dr.md + export completo + runbook de alta/baja | `Parcial` |
| SEC-030 | Sin monitorización de backups | Sin alertas | Backup roto silencioso | Healthchecks — `BACKUP_HEALTHCHECK_URL` — BACKUP_HEALTHCHECK_URL configurable | `Parcial` |
| SEC-052 | Toda la auditoría (con IPs y dispositivos) se devolvía en `GET /api/admin/settings`, y `getAuditLogs` nunca funcionó | `adminController.getSettings` hacía `findMany()` sin filtro; `getAuditLogs` ordenaba por `createdAt`, columna que `GlobalSettings` no tiene, y devolvía `[]` | Exposición masiva de datos personales en cada carga de Ajustes; auditoría ilegible | Auditoría en `AuditLog`; `getSettings` excluye `audit_*` | `Resuelto` (2026-10-19, rama `compliance/fase-0-1`) |
| SEC-055 | Las horas de los informes CSV salían en la zona del servidor (UTC), 1-2 h desplazadas | `fichajeController` usaba `toLocaleTimeString` sin zona | Registro de jornada con horas incorrectas ante la Inspección | `REPORT_TIMEZONE` (Europe/Madrid por defecto) en informes | `Resuelto` (2026-10-20) |
| SEC-056 | Los fichajes se agrupan por día con la fecha UTC (`toISOString`) | `utils/fichajeUtils.js` `groupFichajesByDay` | Un fichaje entre 00:00 y 02:00 (hora española) cuenta en el día anterior | Agrupar por fecha en `REPORT_TIMEZONE` (fase 5, ADR-016) — TZ=Europe/Madrid en el contenedor y claves de día locales | `Resuelto` (2026-10-20) |
| SEC-059 | `/api/events` y `/api/holidays/next` respondían sin autenticación | `routes.js` (antes de `authenticateToken`) | Calendario interno visible para cualquiera | Movidos detrás de la autenticación | `Resuelto` (2026-10-20) |
| SEC-060 | Los retrasos y "hoy" se calculaban en UTC en Docker | `fichajeUtils` usa `getHours()` y el contenedor no tenía TZ | Retrasos no detectados o falsos (1–2 h) | `TZ=Europe/Madrid` + `tzdata` | `Resuelto` (2026-10-20) |
| SEC-061 | Los responsables podían abrir justificantes médicos de su equipo | `fileController` (justificaciones) | Acceso excesivo a datos de salud (art. 9 RGPD) | Solo la persona y RRHH; aperturas auditadas | `Resuelto` (2026-10-20) |
| SEC-062 | La ubicación de los fichajes se guardaba indefinidamente | `Fichaje.latitude/longitude` | Minimización (art. 5.1.c RGPD) | Borrado a los 30 días (`GEO_RETENTION_DAYS`) sin copia al historial | `Resuelto` (2026-10-20) |
| LEG-014 | Sin auditoría de accesos de administradores | Parcial | Abuso no detectable | Auditoría completa | `Parcial` |
| LEG-015 | Sin información/consulta a representantes | Sin proceso | Incumplimiento laboral | Plantilla y registro — docs/legal/08-informacion-registro-jornada.md para informar y consultar a la RLT | `Parcial` |
| LEG-016 | Sin evaluación de convenio/teletrabajo | Sin documento | Registro incorrecto | Revisar por cliente | `Pendiente` |
| LEG-017 | Sin licencia de software/OSS | Sin `LICENSE` | Riesgo comercial | Definir licencia y auditar | `No cumple` |
| LEG-018 | Sin accesibilidad evaluada | Sin auditoría | Exclusión/requisitos públicos | WCAG 2.2 AA | `No evaluado` |

## P2 — Medio

| ID | Hallazgo | Evidencia | Riesgo | Recomendación | Estado |
|---|---|---|---|---|---|
| SEC-031 | `Clear-Site-Data: cache` en cada SPA | `server.js` | Rendimiento | Revisar | `No cumple` |
| SEC-032 | Logs `morgan` con datos de request | `server.js` | PII en logs | Redacción/retención — Emails ya no vuelcan variables y enmascaran destinatarios; morgan sigue sin retención | `Parcial` |
| SEC-033 | Política de contraseñas inconsistente | Login 8 / registro 12 | Debilidad | Unificar y documentar — Login exige 8 a propósito para no bloquear cuentas antiguas; registro, cambio, alta y reset ya exigían 12 + complejidad. Unificado en `strongPassword` con mensajes en español y máximo 128 | `Falso positivo` / unificado |
| SEC-034 | Sin historial de contraseñas | Auth | Reutilización | Historial | `No cumple` |
| SEC-035 | Datos opcionales excesivos | `User.address`, `phone`, `emergencyContact` | Minimización | Revisar necesidad | `Parcial` |
| SEC-036 | Sin `Permissions-Policy` | `server.js` | Funciones no restringidas | Añadir cabecera — Cabecera en `server.js` | `Resuelto` (2026-10-19, rama `compliance/fase-0-1`) |
| SEC-037 | Sin `COOP`/`COEP`/`CORP` completo | `server.js` | Aislamiento | Añadir cabeceras | `Parcial` |
| SEC-038 | Sin protección de dominio en onboarding Android | Diseño futuro | Suplantación/QR malicioso | Validar host y confirmar — La app verifica el servidor y muestra la empresa y el dominio antes de pedir credenciales | `Resuelto` (2026-10-20) |
| SEC-039 | Sin allowlist de URLs de servidor | Diseño futuro | SSRF/phishing | Directorio/validación — Normalización y validación de dirección (16 pruebas); aviso extra fuera de xyonwork.com | `Resuelto` (2026-10-20) |
| SEC-040 | Sin certificado pinning dinámico | Android | MITM con CA maliciosa | Pinning o gateway | `No cumple` |
| SEC-041 | Sin límites de export | Admin ZIP futuro | Exfiltración | Límites, cifrado, auditoría — Export solo ADMIN con MFA, contraseña, cifrado y auditado | `Resuelto` (2026-10-20) |
| SEC-042 | Sin cifrado de backups de migración | `uploads/backups` | Acceso local | Cifrar/retención — Copias previas a migraciones cifradas con la clave de la instancia; scripts/decrypt-file.js | `Resuelto` (2026-10-20) |
| SEC-053 | `GET /api/public/logo` (sin autenticar) devuelve la lista de departamentos | `backend/src/routes.js:70` (probablemente la usa el formulario de registro) | Revela la estructura interna de cada cliente; el plan Android lo usaba para verificar servidores | Endpoint mínimo `GET /api/public/instance` (nombre, logo, versión) y quitar `departments` de lo público si el registro no lo necesita — Departamentos fuera de /public/logo; /public/instance mínimo | `Resuelto` (2026-10-20) |
| SEC-057 | Versiones de la app Android anteriores a la 7.1 no pueden abrir nóminas tras desplegar el backend nuevo | El servidor exige `X-Payroll-Unlock` | Los empleados ven "Introduce tu contraseña" sin diálogo | Publicar la app 7.1 antes o a la vez que el backend | `Pendiente` (despliegue) |

## P3 — Bajo / higiene

| ID | Hallazgo | Evidencia | Recomendación |
|---|---|---|---|
| SEC-043 | Sin `LICENSE` | Repos | Añadir licencia |
| SEC-044 | Sin `SECURITY.md` | Repos | Canal de reporte — **Resuelto**: SECURITY.md |
| SEC-045 | Sin política de contraseñas documentada | Docs | Documentar |
| SEC-046 | Sin inventario de activos | Docs | Crear |
| SEC-047 | Sin plan de formación | Docs | Crear |
| SEC-048 | Sin revisión de proveedores | Docs | Calendarizar |
| SEC-049 | Sin métricas de seguridad | Docs | Definir KPIs |
| SEC-050 | Sin prueba de restore documentada | Docs | Ejecutar y registrar |
| SEC-054 | Al dar de baja a un usuario su imagen de avatar subida sigue en `uploads/public` | `adminController.deleteUser` pone `avatarUrl=null` pero no borra el fichero | Borrar el fichero en la baja o en la purga de retención |
| SEC-058 | multer escribe la subida en claro unos milisegundos antes de cifrarla; el borrado no es seguro | `uploadController.handleUpload` | Recuperable con acceso forense al disco | Cifrado de volumen del host o subida en memoria |
| SEC-063 | `/default-logo.png` no existe (404) cuando no hay logo | `routes.js` `/public/logo` | Devolver `null` y que la interfaz muestre la marca por defecto |
| SEC-064 | Borrar el último fichaje de la cadena fuera de la app no deja hueco detectable | `fichajeTrace.verifyIntegrity` | Anclar periódicamente el último hash (p. ej. en las copias o el informe mensual) |

## Lectura de prioridades (revisión 2026-10-19)

La severidad de la tabla mezcla controles técnicos con procesos (formación, gestión de cambios,
métricas). Para decidir qué hacer primero:

- **Bloquean la venta (técnico):** SEC-001 (MFA), SEC-002/SEC-005 (sesión), SEC-004 (backups),
  LEG-004 (registro de jornada), LEG-006 (derechos), LEG-010/LEG-011 (salud y geolocalización).
- **Bloquean la venta (documental/legal, no se cierran con código):** LEG-001, LEG-002, LEG-003,
  LEG-007, LEG-008, LEG-012, LEG-013.
- **Proceso, antes de escalar:** SEC-016, SEC-021, SEC-022, SEC-023, SEC-046 a SEC-049.
  Importan para enterprise/ISO, pero no deben retrasar lo anterior.

## Fortalezas verificadas

- `server.js`: Helmet, CSP, HSTS, `nosniff`, `frameAncestors`, CORS cerrado.
- `middleware/auth.js`: HS256, rol/departamento desde BD, usuario activo.
- `fileController.js`: autorización por propietario y sin traversal.
- `uploadController.js`: magic bytes, SVG bloqueado, nombres por usuario.
- `auditService.js`: existe intención y acciones auditables.
- `Dockerfile`/`docker-compose.yaml`: no-root, `cap_drop`, `no-new-privileges`.
- Android: Keystore, HTTPS only, sin logging interceptor, backup deshabilitado.
- Migraciones con backup previo.

## Lo que no se ha podido verificar

- Configuración real de Coolify, DNS, TLS, firewall y backups.
- Cifrado del disco/volumen del host.
- Privilegios reales de la base de datos y del usuario de backup.
- Existencia de DPA con proveedores.
- Licencias de todas las dependencias.
- Comportamiento real de la app en dispositivos rooteados.
- Resistencia a ataques (pentest).
- Accesibilidad.
- Cumplimiento del convenio de cada cliente.

## Prioridad de remediación

1. **Legal**: DPA, avisos, RoPA, retención, DPIA.
2. **Jornada**: inmutabilidad, acceso, conservación, export.
3. **Identidad**: MFA, revocación, cookies seguras.
4. **Auditoría**: tabla dedicada append-only.
5. **Backups**: cifrado, offsite, restore probado.
6. **Derechos**: export/borrado/anonimización.
7. **Proveedores**: DPA/SCC, fonts/avatars.
8. **Seguridad de app**: antivirus, CSP, CI, pentest.
9. **Comercial**: contratos, SLA, trust center, Play Data Safety.
10. **Escala**: ISO 27001/SOC 2, SSO, DLP.

## Firma

| Rol | Nombre | Fecha | Firma |
|---|---|---|---|
| Responsable técnico |  |  |  |
| Responsable de privacidad |  |  |  |
| Dirección |  |  |  |
| Revisión legal |  |  |  |
