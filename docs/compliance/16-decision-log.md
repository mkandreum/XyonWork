# 16 — Registro de decisiones (ADR)

**Estado:** vivo · **Formato:** contexto → decisión → consecuencias
**Regla:** si una decisión cambia, se añade otra entrada; no se borra la anterior.

---

## ADR-001 — Una instancia por empresa

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** el backend no tiene `Company` ni `companyId`; `User.email` es único global.
Refactorizar a multitenencia pooled sería costoso y arriesgado.

**Decisión:** desplegar una instancia + PostgreSQL por empresa en Coolify.

**Consecuencias:**
- Aislamiento fuerte y backups/restore por cliente.
- Menos refactor de datos.
- Más coste operativo: N contenedores, N BD, N backups, N actualizaciones.
- Hay que automatizar Coolify y monitorizar recursos.

---

## ADR-002 — El dominio es el identificador de empresa

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** se barajó código de empresa, nombre comercial, email y dominio.

**Decisión:** el dominio asignado identifica a la empresa. El nombre visible se obtiene
del servidor (`companyName`).

**Consecuencias:**
- `acme` → `https://acme.xyonwork.com/api/`.
- `rrhh.acme.com` → dominio completo.
- Hay que gestionar subdominios reservados, TLS y suplantación.
- Para dominios propios hace falta un catálogo `slug → URL`.

---

## ADR-003 — Onboarding Android con código, URL o QR

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** la URL de API está fijada en compilación; no se quiere un APK por cliente.

**Decisión:** pantalla de conexión con tres métodos y verificación previa contra
`/api/public/logo`.

**Consecuencias:**
- Un solo APK.
- Requiere URL dinámica en Retrofit, DataStore y validación de host.
- QR/deep link debe confirmar el dominio antes de credenciales.
- Usuarios actuales mantienen el servidor por defecto.

---

## ADR-004 — Nombre visible desde el servidor

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** el dominio no siempre coincide con el nombre comercial.

**Decisión:** mostrar `companyName` de `/api/public/logo`; fallback al dominio.

**Consecuencias:**
- Branding correcto sin campo extra.
- Depende de que el endpoint público esté disponible.
- Hay que cachear y manejar fallos.

---

## ADR-005 — Compatibilidad con usuarios actuales

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** hay una app publicada apuntando a `work.xyoncloud.win`.

**Decisión:** si no hay servidor guardado, usar el default actual; no forzar onboarding.

**Consecuencias:**
- No se rompe la base instalada.
- El onboarding se ofrece, no se impone.
- Tests de regresión obligatorios.

---

## ADR-006 — Backup automático + export lógico

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** se propuso un ZIP desde admin y backups incrementales.

**Decisión:**
- Backup real: BD + `uploads`, cifrado, local + offsite.
- ZIP de admin: export/portabilidad, no backup principal.

**Consecuencias:**
- Hay que implementar `pg_dump`/`pgBackRest` + `restic`.
- El ZIP debe ser cifrado, auditado y restaurable.
- No se puede depender de que un admin pulse un botón.

---

## ADR-007 — Claves de backup por cliente

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** datos de nóminas y salud; un fallo de clave destruye la recuperación.

**Decisión:** claves por cliente; decidir escrow (cliente/Xyon/ambos) y documentarlo.

**Consecuencias:**
- Más operación.
- Si se pierde la clave, no hay restore.
- El servidor central no debe poder descifrar sin autorización.

---

## ADR-008 — No usar datos de clientes para fines propios

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** riesgo de convertir a Xyon en responsable.

**Decisión:** prohibido marketing, benchmarking o entrenamiento con datos de clientes sin
contrato y base jurídica.

**Consecuencias:**
- Analítica solo agregada/anonimizada.
- Soporte con acceso mínimo y auditado.
- Cláusulas en DPA.

---

## ADR-009 — Auditoría en tabla dedicada

**Fecha:** 2026-10-19 · **Estado:** aceptada (pendiente de implementar)

**Contexto:** `auditService.js` guarda en `GlobalSettings`, mezclado y mutable.

**Decisión:** crear `AuditLog` append-only con retención, consulta y export.

**Consecuencias:**
- Migración de datos existentes.
- Nuevos índices y política de retención.
- No se puede borrar desde admin.

---

## ADR-010 — Self-host de fuentes y avatares

**Fecha:** 2026-10-19 · **Estado:** aceptada (pendiente)

**Contexto:** Google Fonts y ui-avatars.com envían IP/nombre a terceros.

**Decisión:** self-host de fuentes y generación local de avatares.

**Consecuencias:**
- Menos transferencias internacionales.
- Cambios en `index.html`, CSP y avatares existentes.
- Mejor privacidad y rendimiento.

---

## ADR-011 — Revisión legal antes de vender

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** datos de salud, geolocalización, nóminas y fichajes.

**Decisión:** DPA, avisos, RoPA, retención y DPIA revisados por abogado/a y DPO antes de
cerrar el primer cliente.

**Consecuencias:**
- Fase 0 no es opcional.
- Los textos de `09` son borradores.
- Sin revisión, no se debe afirmar cumplimiento.

---

## ADR-012 — No implementar multitenencia pooled ahora

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** una sola BD con `companyId` sería más barata a escala, pero exige refactor y
riesgo de fuga entre clientes.

**Decisión:** posponer hasta que el coste operativo de N instancias lo justifique.

**Consecuencias:**
- Se mantiene el modelo actual.
- Si se migra, será un proyecto aparte con auditoría de aislamiento.
- La app Android no cambia por esta decisión.

---

## ADR-013 — Documentación como fuente de contexto

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** otra IA/persona debe continuar el trabajo.

**Decisión:** `docs/compliance/` + `14-ai-handbook.md` + `AGENTS.md` son la fuente de
contexto. El código y los contratos firmados prevalecen.

**Consecuencias:**
- Hay que actualizar docs al cambiar código.
- No se marcan controles como cumplidos sin evidencia.
- Las decisiones nuevas se añaden aquí.

---

## ADR-014 — Dar de baja a un usuario es bloquear, no borrar

**Fecha:** 2026-10-19 · **Estado:** aceptada e implementada

**Contexto:** `DELETE /api/admin/users/:id` borraba físicamente al usuario y, por
`onDelete: Cascade`, sus fichajes, nóminas y solicitudes. El registro de jornada debe
conservarse 4 años y las nóminas su plazo laboral/fiscal. Anonimizar tampoco sirve durante
ese plazo: la inspección debe poder saber de quién es cada registro.

**Decisión:** la baja pone `active=false` y `deletedAt`, sustituye la contraseña por una
aleatoria, borra teléfono, dirección, contacto de emergencia, avatar, token de reset,
suscripciones push y notificaciones, y conserva el resto. Reactivar (`active=true`) anula la
baja. La purga o anonimización definitiva será un proceso de retención aparte (pendiente).

**Consecuencias:**
- El email sigue ocupado mientras dure la retención; para recontratar, se reactiva.
- La API conserva la misma ruta: la app Android no necesita cambios.

---

## ADR-015 — Verificación de servidor en Android con un endpoint mínimo

**Fecha:** 2026-10-19 · **Estado:** aceptada (implementación en fase 3)

**Contexto:** el diseño original verificaba el servidor con `GET /api/public/logo`, que es
público y devuelve también los departamentos (SEC-053).

**Decisión:** crear `GET /api/public/instance` con nombre, logo, versión y `apiVersion`, sin
datos internos. Revisar si `departments` puede salir del endpoint público.

---

## ADR-016 — Registro de jornada: reforzar el modelo actual, no reescribirlo

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** `05-registro-horario.md` propone sustituir `Fichaje` por `TimeEvent`,
`DailyWorkSummary`, etc. Eso rompería a la vez web, Android e informes.

**Decisión:** mantener `Fichaje` y `FichajeAdjustment` y añadir: prohibición de UPDATE/DELETE
por trigger (como en `AuditLog`), correcciones solo como registros nuevos, hash encadenado,
cierre mensual, zona horaria `Europe/Madrid`, export para trabajador e inspección y retención
de 4 años.

---

## ADR-017 — El ZIP de exportación completa solo después de MFA

**Fecha:** 2026-10-19 · **Estado:** aceptada

**Contexto:** el ZIP contiene nóminas y datos de toda la plantilla. Sin MFA, robar una
contraseña de admin equivale a llevarse todo.

**Decisión:** el ZIP (fase 6) depende de MFA para administradores (fase 4) y exige
reautenticación, cifrado, enlace temporal y auditoría.

---

## ADR-018 — Backups, fase 1: contenedor de backup con pg_dump + restic

**Fecha:** 2026-10-19 · **Estado:** aceptada (implementación en fase 2)

**Decisión:** un servicio `backup` en el mismo `docker-compose.yaml` hace `pg_dump -Fc` y
`restic` de `uploads/`, cifrado, con destino S3 compatible configurable, retención 7/4/12 y
aviso por healthcheck. `pgBackRest`/PITR, object lock y central propia quedan para la fase 2
comercial.

---

## ADR-019 — Sesión web en cookie `HttpOnly` sin romper Android

**Fecha:** 2026-10-19 · **Estado:** aceptada (implementación en fase 4)

**Decisión:** la web pasa a cookie `HttpOnly` + `Secure` + `SameSite=Strict` con protección
CSRF; el backend sigue aceptando `Authorization: Bearer` para la app Android.

---

## ADR-020 — Nóminas: contraseña de la cuenta para abrirlas

**Fecha:** 2026-10-20 · **Estado:** aceptada e implementada

**Decisión:** `POST /api/payrolls/unlock` comprueba la contraseña y emite un token de 5 minutos
(firmado con una clave derivada de `JWT_SECRET`, distinta de la de sesión, ligado al usuario).
`GET /api/files/payrolls/*` exige ese token en `X-Payroll-Unlock` para **todos los roles**.
Contraseña incorrecta = 403 `WRONG_PASSWORD` (no cierra sesión), limitado por `authLimiter` y
auditado. El token vive solo en memoria (web y Android).

**Consecuencias:** robar la sesión no basta para descargar nóminas. Las apps Android < 7.1 no
pueden abrirlas (SEC-057).

---

## ADR-021 — Cifrado en reposo de ficheros privados

**Fecha:** 2026-10-20 · **Estado:** aceptada e implementada

**Decisión:** nóminas y justificantes se guardan con AES-256-GCM (`XYF1` + IV + tag), con clave
HKDF de `ENCRYPTION_KEY`. Los antiguos se cifran al arrancar; los cifrados con una clave anterior
se recifran. **Perder `ENCRYPTION_KEY` = perder los ficheros**: va en el paquete de secretos.

---

## ADR-022 — Zona horaria de los informes

**Fecha:** 2026-10-20 · **Estado:** aceptada e implementada

**Decisión:** los informes formatean las horas en `REPORT_TIMEZONE` (por defecto
`Europe/Madrid`). La agrupación por día sigue en UTC hasta la fase 5 (SEC-056).

---

## Nota sobre identificadores

`14-ai-handbook.md` usaba `D-001`…`D-014`, que no coinciden con estos `ADR`. A partir de
ahora el identificador canónico es `ADR-xxx`.
