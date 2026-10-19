# Agent changelog — XyonEmpleados (web + backend)

Registro de cambios hechos por asistentes, decisiones y verificaciones. Añadir una entrada
por sesión; no borrar las anteriores.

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
