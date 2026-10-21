# Auditoría del sistema de fichaje (web + backend + app)

Rama `audit/fichaje-hardening` en `xyonwork` y `xyonworkapp`. Sin push: pendiente de revisión.

## Errores corregidos

### Seguridad y permisos
- **Avisos de llegada tarde**: cualquier empleado podía crearlos (solo se comprobaba el departamento) y el
  destinatario venía del body sin comprobar. Ahora: solo MANAGER/ADMIN, el destinatario es el dueño del
  fichaje, solo sobre ENTRADA, no a uno mismo, y queda en auditoría. Un fallo de SMTP ya no devuelve 500
  con el aviso creado.
- **Ajustes de fichaje**: aprobar/rechazar eran no atómicos (doble aprobación concurrente). Ahora se
  reclama la solicitud en la transacción (409 si ya se resolvió). Rechazar exige motivo y queda auditado.

### Integridad de datos
- Ajustes tipo EDIT: se aceptaban horas inválidas o futuras y al aprobar podían dejar la salida antes de la
  entrada. Ahora se valida al crear y la secuencia del día (y del día de origen) al aprobar.
- Altas/ediciones manuales: validación de secuencia con **turnos de noche** (la salida de madrugada ya no
  se rechaza) y bloqueo por empleado.
- Turnos: `toleranciaMinutos: 0` se guardaba como 10; sin validar horas, orden del horario partido ni días.
  Validación común (`shiftValidation.js`) para todas las rutas.
- Coordenadas GPS con valor 0 se perdían; ahora solo se aceptan números finitos.

### Cálculo (tarde / anticipada / informes)
- Un único turno en el día: una llegada con >2 h de retraso no se marcaba tarde (no había turno asignado).
- El turno asignado por el responsable (`UserShiftAssignment`) se ignoraba al evaluar; ahora manda.
- "Faltan fichajes" marcaba a la vez tarde y salida anticipada (y habilitaba avisos de retraso erróneos).
- Cada fichaje del día se pintaba como tarde; ahora solo el que causa la incidencia.
- Informe: vacaciones **pendientes/rechazadas** contaban como vacaciones y ocultaban el día; fines de semana
  de vacaciones contaban como días; el día en curso contaba como ausencia.
- `/fichajes/history`: fechas `YYYY-MM-DD` interpretadas en UTC (perdían la primera hora del día) y fechas
  inválidas daban 500; ahora 400 y límite de 5000 filas.
- Recordatorios de entrada: se enviaban a quien estaba de vacaciones, en día libre o asignado a otro turno.
- `selectClosestShift` escribía varias líneas de log por fichaje de cada día de cada empleado.

### Web
- **Navegar de semana en el equipo no cargaba esa semana** (solo movía las cabeceras): ahora `weekStart`.
- El cronómetro de jornada salía `--:--:--` en turnos de noche (la entrada es del día anterior).
- Responsable y admin no podían corregir ni borrar fichajes (los endpoints existían sin interfaz).
- Estadísticas del responsable contaban empleados sin fichajes como "correctos".
- Emparejado entrada/salida por posición (rompía con turnos de noche); ahora secuencial.

### App Android
- La tarjeta "falta la salida" no permitía solicitarla; ahora abre la solicitud (ADD_EXIT) con validación.
- Aviso de retraso apuntaba a la primera entrada, no a la entrada tarde.
- Fichajes del admin: navegación por meses (antes solo el mes actual).

## Diseño
Pantalla única de equipo (`TeamFichajesView`) para responsable y admin con el lenguaje de la marca:
semana con celdas por estado (correcto lima, incidencia coral, falta salida sol, en curso lila), totales,
diálogo de día para corregir/añadir/borrar con motivo, y banner de ajustes pendientes.

## Día olvidado (ADD_DAY)
El empleado puede pedir un día entero sin fichar (entrada + salida) desde el detalle del día en el calendario
(web y app): hasta 60 días atrás, mismo día, sin fichajes ese día y sin otra solicitud pendiente. Lo aprueba
su responsable o un administrador, que ve «Día olvidado» con ambas horas; al aprobar se crean los dos fichajes
(origen MANUAL, validados dentro de la transacción con bloqueo por usuario) y queda en auditoría. Migración
`013_adjustment_add_day.sql` (`fichajeId` pasa a ser opcional, nueva columna `requestedExitTimestamp`).

## Pendiente / recomendado
- Probar con base de datos real (aquí no había PostgreSQL): los controladores se probaron con Prisma simulado.
- Vista mensual de equipo en la web (hoy: semana + informes por rango).
- Ocultar "Aprobar" en las solicitudes propias del responsable en la app (el servidor ya lo rechaza).
