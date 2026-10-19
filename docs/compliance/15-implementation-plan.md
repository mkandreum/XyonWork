# 15 — Plan técnico de implementación

**Estado:** plan · **No implementado todavía**
**Objetivo:** convertir las decisiones en tareas verificables, sin escribir código aún.

## Revisión 2026-10-19 (v0.3) — leer antes que el resto

Correcciones al plan tras contrastarlo con el código:

1. **A3:** verificar con `GET /api/public/instance` (ADR-015), no con `/api/public/logo`, que
   expone los departamentos (SEC-053).
2. **D5 (ZIP):** no antes de MFA (ADR-017).
3. **D1–D2:** empezar con contenedor `backup` (pg_dump + restic); pgBackRest/PITR después
   (ADR-018).
4. **Fase E:** reforzar `Fichaje`/`FichajeAdjustment` en lugar de crear `TimeEvent` (ADR-016).
5. **Fase F (cookies):** cookie `HttpOnly` + CSRF en web manteniendo Bearer en Android (ADR-019).
6. **Usuarios:** la baja ya no borra (ADR-014); queda el proceso de purga por retención.

### Orden de ejecución acordado

| # | Fase | Estado |
|---|---|---|
| 0 | Documentación en el repo y correcciones | Hecho (rama `compliance/fase-0-1`) |
| 1 | Arreglos rápidos: fuentes, avatares, `AuditLog`, baja, `pg_hba`, cabeceras, contraseñas | Hecho (rama `compliance/fase-0-1`) |
| 2 | Backups (contenedor, cifrado, offsite, restore probado) | Hecho en código (2026-10-20); falta simulacro en Docker real y configurar offsite |
| 2b | Nóminas con contraseña y ficheros cifrados (ADR-020, ADR-021) | Hecho (web, backend y Android 7.1) |
| 2c | Informes PDF/CSV por empleado o departamento y fechas libres | Hecho |
| 2d | Correos con la marca de la empresa y logs sin datos personales | Hecho |
| 3 | Android multiempresa + `/api/public/instance` | Pendiente |
| 4 | Identidad: MFA, sesiones, cookie `HttpOnly` | Pendiente |
| 5 | Registro de jornada (incremental) | Pendiente |
| 6 | Derechos, export por empleado, ZIP cifrado | Pendiente |
| 7 | Coolify: plantilla y script de alta | Pendiente (requiere acceso) |
| 8 | Borradores legales y Data Safety | Pendiente (requiere revisión legal) |
| 9 | CI: npm audit, Trivy, Dependabot | Pendiente |

---

## Fase A — Android multiempresa (prioridad alta)

### A1. Modelo de configuración de servidor

- [ ] Añadir a DataStore:
  - `serverBaseUrl` (siempre termina en `/api/`);
  - `companyName`;
  - `companyLogoUrl`;
  - `serverVerifiedAt`;
  - `serverSource` (`CODE|URL|QR|DEFAULT`).
- [ ] Valores por defecto para usuarios actuales:
  - `https://work.xyoncloud.win/api/`;
  - no forzar onboarding si ya hay sesión.
- [ ] Limpiar `serverBaseUrl` al pulsar “Cambiar empresa”, junto con token y caché.

### A2. Normalización y validación

- [ ] Función pura `normalizeServerInput(input)`:
  - trim, minúsculas, quitar `https://`, `http://`, barras finales, `/api`;
  - si no contiene punto → `https://<slug>.xyonwork.com/api/`;
  - si contiene punto → `https://<host>/api/`;
  - rechazar espacios, `@`, `..`, path/query inesperados;
  - validar etiquetas DNS (1–63, `[a-z0-9-]`, no empezar/terminar con guion);
  - exigir HTTPS.
- [ ] Lista de subdominios reservados: `app`, `api`, `admin`, `www`, `status`, `soporte`,
  `mail`, `cdn`, `assets`.
- [ ] Tests unitarios de normalización y rechazo.

### A3. Verificación de instancia

- [ ] Llamar a `GET {base}/public/logo` (sin token).
- [ ] Validar respuesta: `companyName`, `logoUrl`, `departments`.
- [ ] Mostrar pantalla de confirmación con logo, nombre y dominio.
- [ ] No permitir login hasta confirmar.
- [ ] Si falla: mensaje claro y opción de reintentar.

### A4. Retrofit dinámico

- [ ] Sustituir el uso directo de `BuildConfig.API_BASE_URL` por un proveedor de URL.
- [ ] Opciones:
  - recrear `Retrofit`/`Api` al cambiar de servidor; o
  - interceptor que reescriba el host.
- [ ] El token solo se adjunta al host actual.
- [ ] Validaciones de URLs de archivos usan el host actual
  (`ContentScreens.kt:51`, `AdminKit.kt:179`, `ViewModels.kt:305`).
- [ ] Hilt: `SessionStore`/`ServerConfigStore` como fuente de verdad.
- [ ] Al cambiar de servidor: cancelar workers, recordatorios y caché.

### A5. Onboarding UI

- [ ] Pantalla “Conecta con tu empresa”.
- [ ] Tres métodos:
  - campo código/dominio;
  - campo URL;
  - botón QR.
- [ ] Copy en español, accesible.
- [ ] Mostrar ayuda: “Ejemplo: acme o acme.xyonwork.com”.
- [ ] “Cambiar empresa” en ajustes/perfil.
- [ ] Mantener login actual si ya hay servidor guardado.

### A6. QR

- [ ] Decidir librería: CameraX + ML Kit o ZXing.
- [ ] Permiso de cámara solo al abrir escáner.
- [ ] Aceptar:
  - URL HTTPS;
  - texto con dominio;
  - JSON con `url` si se decide.
- [ ] Validar host y confirmar antes de credenciales.
- [ ] Deep link/universal link:
  - `https://<tenant>/conectar` con fallback web;
  - o esquema propio si se acepta el trade-off.
- [ ] No incluir secretos en el QR.

### A7. Compatibilidad

- [ ] Tests con:
  - instalación nueva;
  - usuario existente con token;
  - cambio de empresa;
  - servidor inválido;
  - HTTP;
  - dominio con puerto;
  - IDN/punycode.
- [ ] No romper `work.xyoncloud.win`.

### Criterios de aceptación

- Un usuario puede conectar con `acme`, URL completa o QR.
- Ve el nombre/logo correcto antes de login.
- El token no se envía a otro host.
- Cambiar de empresa limpia sesión/caché.
- Usuarios actuales no notan regresión.
- Tests y lint pasan.

---

## Fase B — Backend para multiempresa

### B1. Endpoint de instancia

Ya existe `GET /api/public/logo` con `companyName`, `logoUrl`, `departments`.
Opcionalmente añadir `GET /api/public/instance` con:

```json
{
  "name": "Acme",
  "domain": "acme.xyonwork.com",
  "version": "7.0",
  "features": ["fichajes", "nominas"],
  "apiVersion": 1
}
```

- [ ] Sin datos sensibles.
- [ ] Rate limit.
- [ ] Cache corta.
- [ ] Usado por Android para verificar.

### B2. Branding

- [ ] `companyName`, `logoUrl`, colores ya en `GlobalSettings`.
- [ ] Asegurar que el onboarding los muestra.
- [ ] Fallback si no hay logo.

### B3. Registro de tenants (externo a la app)

- [ ] Tabla/JSON/panel con:
  - `slug`;
  - `domain`;
  - `baseUrl`;
  - `companyName`;
  - `coolifyAppId`;
  - `dbId`;
  - `plan`;
  - `status`;
  - `version`;
  - `lastBackupAt`.
- [ ] No almacenar secretos en claro.
- [ ] Servirá para dominios propios y soporte.

### Criterios de aceptación

- La app puede verificar cualquier instancia con branding.
- El registro permite saber qué URL pertenece a cada cliente.
- No hay cambios de modelo de datos de empleados.

---

## Fase C — Coolify y dominios

### C1. DNS/TLS

- [ ] `*.xyonwork.com` → servidor.
- [ ] Certificado wildcard (DNS-01) o certificado por subdominio.
- [ ] HSTS.
- [ ] Renovación automática.
- [ ] Dominios propios: CNAME + certificado individual.

### C2. Stack por tenant

- [ ] Crear app + DB PostgreSQL por cliente.
- [ ] Variables:
  - `JWT_SECRET` único;
  - `ENCRYPTION_KEY` única;
  - `POSTGRES_PASSWORD` única;
  - `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD`;
  - `FRONTEND_URL=https://<dominio>`;
  - VAPID si aplica.
- [ ] Healthcheck `/api/health`.
- [ ] Límites de recursos.
- [ ] Backups.
- [ ] Monitorización.

### C3. Automatización

- [ ] Script/API que cree:
  - proyecto;
  - app;
  - DB;
  - variables;
  - dominio;
  - backup;
  - alertas.
- [ ] Idempotente.
- [ ] Registro en el catálogo de tenants.
- [ ] No imprimir secretos.

### C4. Actualizaciones

- [ ] Versión fijada por imagen/tag.
- [ ] Despliegue escalonado.
- [ ] Rollback.
- [ ] Migraciones automáticas ya existen.
- [ ] Backup pre-migración ya existe.

### Criterios de aceptación

- Alta de tenant en < 15 minutos.
- TLS correcto.
- Secretos únicos.
- Backup configurado.
- Rollback documentado.

---

## Fase D — Backups y DR

### D1. BD

- [ ] `pg_dump -Fc` diario o cada 6 h.
- [ ] `pgBackRest` + WAL si se quiere PITR.
- [ ] Retención local.
- [ ] Verificación `pg_restore --list`.

### D2. Archivos

- [ ] `restic backup /app/uploads`.
- [ ] Repo local + offsite.
- [ ] Cifrado nativo.
- [ ] `restic check`.
- [ ] Object lock.

### D3. Secretos

- [ ] Bundle cifrado con `ENCRYPTION_KEY`, `JWT_SECRET`, VAPID, DB.
- [ ] Guardado fuera del servidor.
- [ ] Procedimiento de escrow.

### D4. Restore

- [ ] Runbook.
- [ ] Prueba mensual en entorno limpio.
- [ ] Verificar login, nómina, fichaje.
- [ ] Registrar resultado.

### D5. Admin ZIP

- [ ] Generación asíncrona.
- [ ] BD + `uploads` + manifest + checksums.
- [ ] Cifrado.
- [ ] Enlace temporal.
- [ ] Auditoría.
- [ ] Borrado posterior.

### Criterios de aceptación

- RPO/RTO definidos.
- Restore exitoso documentado.
- Alerta si falla un backup.
- ZIP restaurable en instancia nueva.

---

## Fase E — Registro de jornada

- [ ] `TimeEvent` append-only.
- [ ] `TimeCorrection` append-only.
- [ ] `DailyWorkSummary`.
- [ ] `PeriodClose`.
- [ ] Hash encadenado.
- [ ] UTC + `Europe/Madrid`.
- [ ] Pausas/descansos.
- [ ] Horas extras/complementarias.
- [ ] Jornada parcial.
- [ ] Teletrabajo.
- [ ] Acceso trabajador.
- [ ] Acceso representantes.
- [ ] Export inspección.
- [ ] Retención 4 años.
- [ ] Bloqueo tras baja.
- [ ] Cierre mensual y acuse.
- [ ] Texto informativo.

### Criterios de aceptación

- Registro diario completo.
- Correcciones trazables.
- No se puede borrar silenciosamente.
- Export legal verificable.
- Retención y bloqueo funcionan.

---

## Fase F — Seguridad y derechos

- [ ] MFA admin/soporte.
- [ ] Revocación de sesiones.
- [ ] Cookies seguras o equivalente.
- [ ] `AuditLog` append-only.
- [ ] Export/borrado/anonimización.
- [ ] Antivirus uploads.
- [ ] Rate limit por cuenta.
- [ ] Verificación email.
- [ ] CSP sin `unsafe-inline`.
- [ ] CI: npm audit, Trivy, SAST.
- [ ] Pentest.
- [ ] Self-host fonts/avatares.
- [ ] Play Data Safety.

---

## Fase G — Legal y comercial

- [ ] DPA, avisos, términos, cookies.
- [ ] RoPA y retención.
- [ ] DPIA geolocalización/salud.
- [ ] Lista de subencargados.
- [ ] Trust center.
- [ ] SLA/soporte.
- [ ] Facturación.
- [ ] Seguro.
- [ ] Revisión legal.

---

## Orden recomendado

1. Legal P0 (sin código).
2. Backups cifrados (protege datos ya existentes).
3. Android multiempresa.
4. Coolify automation.
5. Registro de jornada.
6. Seguridad P1.
7. Comercial/Play.
8. Certificaciones.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Cambiar Android rompe usuarios | Mantener default y tests de regresión |
| Token a host equivocado | Validar host dinámico |
| QR malicioso | Confirmar dominio |
| N instancias sin automatizar | Coolify API + catálogo |
| Backup no restaurable | Prueba mensual |
| Registro de jornada incompleto | Diseñar antes de UI |
| Legal se retrasa | Abogado/a externo y plantillas |
| Coste de infraestructura | Medir RAM/CPU por tenant |
