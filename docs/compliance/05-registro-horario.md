# 05 — Registro de jornada (España)

**Estado:** borrador · **Revisión legal:** pendiente
**Normas:** ET art. 34.9 (RDL 2/2015), RDL 8/2019, LISOS, Ley 10/2021 (si hay teletrabajo)

> El registro de jornada es una obligación del empresario (cliente). Xyon es el proveedor
> de la herramienta. El cliente debe informar y, si procede, consultar a la representación
> legal de los trabajadores.

## 1. Qué exige la norma

| Requisito | Detalle | Estado en la app |
|---|---|---|
| Registro diario | Hora de inicio y de finalización de la jornada de cada trabajador | `Parcial` |
| Conservación | 4 años, a disposición de trabajador, representantes e inspección | `No cumple` |
| Accesibilidad | El trabajador debe poder consultar su registro | `Parcial` |
| Representantes | Acceso al registro | `No cumple` |
| Inspección | Entrega en formato útil | `Parcial` (CSV/PDF) |
| Fiabilidad | Registro íntegro, no manipulado | `Parcial` |
| Correcciones | Trazabilidad de cambios y motivos | `Parcial` |
| Jornada real | Inicio/fin, no solo presencia | `Parcial` |
| Horas extras | Registro y cómputo | `Parcial` |
| Tiempo parcial | Proporcionalidad y registro | `No evaluado` |
| Teletrabajo | Registro y desconexión | `No evaluado` |
| Información | Comunicación al trabajador y representantes | `No cumple` |
| Conservación legal vs supresión | Bloqueo, no borrado indiscriminado | `No cumple` |

La norma no exige una tecnología concreta, pero el registro debe ser **fiable, accesible y
no manipulable**. La doctrina y las guías de inspección recomiendan registro digital con
trazabilidad.

## 2. Qué hace hoy la aplicación

- Fichaje de entrada/salida (`Fichaje` con `tipo`, `timestamp`, `department`).
- Geolocalización opcional (`latitude`, `longitude`, `accuracy`).
- Correcciones manuales por manager/admin con motivo (`FichajeAdjustment`).
- Fichajes manuales por manager/admin (`fichajeAdminController`).
- Historial semanal/mensual y por departamento.
- Informes CSV/PDF (`utils/attendanceReport.ts`, endpoints de reporte).
- Avisos de retraso/salida anticipada.
- Auditoría de algunas acciones en `auditService`.

## 3. Gaps principales

### 3.1 Conservación y acceso

- No hay política de retención de 4 años.
- No hay pantalla específica para que el trabajador descargue su registro legal.
- No hay acceso para representantes legales.
- No hay exportación específica para inspección con formato y verificación.
- El borrado de usuario puede eliminar fichajes por cascada, lo que puede chocar con la
  obligación de conservación.

### 3.2 Integridad y trazabilidad

- `Fichaje` y `FichajeAdjustment` no son un log inmutable: se pueden modificar/borrar por
  administración.
- La auditoría se guarda en `GlobalSettings` (`auditService.js`), mezclada con ajustes y
  potencialmente modificable.
- No hay firma/hash encadenado de registros.
- No hay cierre diario ni bloqueo de periodos.
- No hay registro de "quién vio" el registro.
- No hay zona horaria explícita; se usa la hora del servidor.
- No hay control específico de cambios de hora/DST.

### 3.3 Contenido del registro

- No se registran pausas/descansos de forma estructurada.
- No se calcula jornada efectiva diaria con descansos.
- No se distingue jornada ordinaria, complementaria, extra o nocturna.
- No hay cómputo anual de horas extras.
- No hay gestión de festivos por convenio más allá de `Holiday`.
- No hay registro de trabajo remoto.
- No hay firma del trabajador del cierre mensual.
- No hay texto legal/informativo en la app.

### 3.4 Geolocalización

- Se almacenan coordenadas sin DPIA ni evaluación de proporcionalidad.
- No hay alternativa clara sin GPS.
- No hay retención diferenciada.
- No hay control de precisión/redondeo.
- Ver [`templates/DPIA-geolocalizacion.md`](templates/DPIA-geolocalizacion.md).

## 4. Diseño recomendado

### 4.1 Modelo de datos

> **Revisión 2026-10-19:** se decidió no reescribir el modelo (ADR-016). Lo de abajo sirve como
> referencia de requisitos; la implementación refuerza `Fichaje` y `FichajeAdjustment`.

Separar el **evento inmutable** del **estado calculado**:

```
TimeEvent (append-only)
  id, userId, type (CLOCK_IN/CLOCK_OUT/BREAK_START/BREAK_END),
  occurredAt (UTC), timezone, source (WEB/ANDROID/MANUAL/IMPORT),
  location (opcional, minimizada), createdBy, createdAt,
  hashPrev, hashSelf, signature?

TimeCorrection (append-only)
  id, eventId, requestedBy, approvedBy, oldValue, newValue,
  reason, status, createdAt, approvedAt

DailyWorkSummary (derivado)
  userId, date, timezone, firstIn, lastOut, breaks, effectiveMinutes,
  overtimeMinutes, status, version

PeriodClose
  userId/company, year, month, closedAt, closedBy, hash, workerAckAt
```

Reglas:

- Nunca borrar un evento; se corrige con otro evento.
- `hashSelf = SHA-256(hashPrev + datos)` para detectar manipulación.
- Guardar UTC + zona horaria (`Europe/Madrid`) y calcular en local.
- Registrar `source` y `createdBy`.
- Bloquear periodos cerrados; reabrir con auditoría.
- Exportar con hash y verificación.

### 4.2 Roles y accesos

- **Trabajador:** ver/exportar su registro; solicitar corrección.
- **Manager:** ver su equipo según departamento; aprobar correcciones; no borrar.
- **Admin/RRHH:** configurar, cerrar periodos, exportar; acceso auditado.
- **Representantes:** acceso de solo lectura al registro agregado/por trabajador según
  ley y acuerdo.
- **Inspección:** exportación oficial bajo solicitud.

### 4.3 Informes

- Registro diario por trabajador (inicio, fin, pausas, efectivo, extras).
- Registro mensual con totales y firma/acuse.
- Export CSV/PDF con metadatos: empresa, periodo, zona horaria, versión, hash.
- Informe de correcciones y auditoría.
- Informe de horas extras y complementarias.
- Informe de teletrabajo, si aplica.

### 4.4 Conservación

- 4 años desde el registro.
- Bloqueo tras la baja del trabajador; no borrado en cascada.
- Backups incluidos en la retención.
- Borrado seguro solo tras el plazo y obligaciones legales.
- Documentar excepciones (litigios, inspección).

## 5. Texto informativo mínimo para trabajadores

Debe incluir:

- qué se registra (inicio/fin, pausas, ubicación si aplica);
- finalidad (control horario y obligaciones laborales);
- base jurídica;
- quién accede;
- plazo de conservación;
- cómo solicitar corrección;
- derechos y contacto;
- uso de geolocalización, si existe, y alternativa.

## 6. Checklist de cumplimiento

- [ ] Registro diario de inicio y fin.
- [ ] Pausas/descansos computados.
- [ ] Horas extras y complementarias.
- [ ] Jornada parcial.
- [ ] Teletrabajo, si aplica.
- [ ] Zona horaria y DST.
- [ ] Correcciones con motivo y aprobación.
- [ ] Registro inmutable/hash.
- [ ] Cierre mensual y acuse del trabajador.
- [ ] Acceso del trabajador.
- [ ] Acceso de representantes.
- [ ] Export para inspección.
- [ ] Conservación 4 años.
- [ ] Bloqueo tras baja.
- [ ] Información y consulta previa.
- [ ] DPIA de geolocalización.
- [ ] Auditoría de accesos.
- [ ] Backup y restauración.

## 7. Riesgos

- Sanción administrativa por no llevar registro o no conservarlo.
- Nulidad de pruebas en despido si el registro es manipulable.
- Reclamaciones por vigilancia excesiva o geolocalización desproporcionada.
- Pérdida de datos por borrado en cascada o backup insuficiente.
- Incumplimiento del derecho de acceso del trabajador.

## 8. Preguntas para el cliente

- ¿Qué convenio colectivo aplica?
- ¿Hay jornada flexible, turnos partidos, nocturnos o complementarias?
- ¿Se registran pausas? ¿Cómo se computan?
- ¿Hay teletrabajo?
- ¿Se exige geolocalización? ¿Para qué?
- ¿Quién debe ver los justificantes médicos?
- ¿Qué retención exige el convenio?
- ¿Hay representantes legales? ¿Se les debe dar acceso?
- ¿Cómo se gestionan correcciones y cierres?
