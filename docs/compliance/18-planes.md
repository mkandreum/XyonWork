# 18 — Planes: qué incluye cada uno y cómo activarlo

Cada empresa tiene su propia instancia (Coolify). El plan se elige con la variable `XYON_PLAN` del
servicio `app`. Al cambiarla y redesplegar, la web y la app Android muestran u ocultan los módulos
en el siguiente arranque. **Cambiar de plan nunca borra datos**: si se baja de plan, el módulo deja
de estar disponible (la API responde `403 PLAN_REQUIRED`) y deja de verse. Si se vuelve a subir,
reaparece todo tal y como estaba.

Código: `backend/src/services/plan.js`, `GET /api/plan`, `hooks/usePlan.ts` y `components/PlanGate.tsx`
en la web, y `ui/Plan.kt` en la app.

## Planes

| | **Esencial** (`basico`) | **Pro** (`profesional`) | **Empresa** (`empresa`) |
|---|---|---|---|
| Precio web (orientativo) | 39 €/mes | 79 €/mes | 149 €/mes |
| Empleados activos | 10 | 50 | Sin límite |
| Administradores | 1 | Sin límite | Sin límite |
| Fichaje web y app (Oficina/Casa, sin conexión, GPS) | ✔ | ✔ | ✔ |
| Vacaciones y ausencias (aprueba RRHH) | ✔ | ✔ | ✔ |
| Calendario, noticias, eventos, beneficios | ✔ | ✔ | ✔ |
| Informes de asistencia PDF/CSV, registro de jornada, integridad | ✔ | ✔ | ✔ |
| MFA, cifrado, copias automáticas, exportación `.xyonbackup` | ✔ | ✔ | ✔ |
| Nóminas cifradas con contraseña y firma (`payroll`) | — | ✔ | ✔ |
| Responsables de equipo con aprobación en dos pasos (`managers`) | — | ✔ | ✔ |
| Ajustes de fichaje con aprobación (`adjustments`) | — | ✔ | ✔ |
| Avisos de asistencia / retrasos (`lateNotices`) | — | ✔ | ✔ |
| Notificaciones push web (`push`) | — | ✔ | ✔ |
| Turnos asignables (`shifts`) | — | — | ✔ |
| Importación CSV de empleados (`import`) | — | — | ✔ |
| Plantillas de email editables (`emailTemplates`) | — | — | ✔ |
| Diseño del inicio con widgets (`widgets`) | — | — | ✔ |
| Copia externa (S3 UE) | Solo local | ✔ | ✔ (cada 6 h recomendado) |

Las cuentas desactivadas o dadas de baja **no ocupan plaza**. Los horarios por departamento, la
ubicación de oficina y los avisos dentro de la app (sin Firebase) están en todos los planes.

## Activar o cambiar un plan

1. **Alta nueva**: `node deploy/new-tenant.cjs <codigo> --plan basico|profesional|empresa` escribe
   `XYON_PLAN` en el fichero de variables que se pega en Coolify (runbook 17).
2. **Cambio de plan**: Coolify → la aplicación del cliente → *Environment Variables* → cambiar
   `XYON_PLAN` → **Redeploy**. Unos segundos de corte; los datos no se tocan.
3. **Comprobar**: Admin → Usuarios muestra «Plan X · N de M empleados activos». También responde
   `GET /api/plan` (requiere sesión).

### Ajustes a medida (opcional)

| Variable | Efecto |
|---|---|
| `XYON_MAX_USERS` | Sustituye el límite de empleados activos del plan (`0` = sin límite). Útil para packs (p. ej. Esencial con 15). |
| `XYON_MAX_ADMINS` | Sustituye el límite de administradores (`0` = sin límite). |

Un valor no válido se ignora y se usa el del plan. Si `XYON_PLAN` no está definida o es desconocida, se usa `empresa` (todo activo): así actualizar el código nunca quita un módulo a una instancia que ya estaba funcionando. `deploy/new-tenant.cjs` siempre escribe el plan explícitamente.

## Qué pasa al llegar al límite o bajar de plan

- **Límite de empleados**: el registro con código de invitación, el alta manual, la importación
  y la reactivación de cuentas responden `403 PLAN_LIMIT` con un mensaje claro. Las cuentas que
  ya existían siguen funcionando: el límite solo frena altas nuevas.
- **Responsables sin plan Pro**: no se pueden nombrar nuevos responsables. Las solicitudes de
  vacaciones van directamente a RRHH (`PENDING_ADMIN`). Los responsables que ya existían conservan
  su rol, pero sus pantallas de equipo quedan ocultas.
- **Nóminas sin plan Pro**: los PDFs siguen cifrados en el servidor y no se borran. Mientras el plan
  no los incluya no se pueden descargar desde la aplicación; si un empleado los pide en ejercicio de
  su derecho de acceso (RGPD art. 15), se entregan con la exportación completa o
  `scripts/decrypt-file.js`.
- **Registro de jornada**: está en todos los planes y no depende del plan, porque es una
  obligación legal (art. 34.9 ET).
