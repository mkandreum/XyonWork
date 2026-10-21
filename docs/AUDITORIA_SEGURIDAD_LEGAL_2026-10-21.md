# Auditoría de seguridad del código y de legalidad española

**Fecha:** 2026-10-21 · **Alcance:** `xyonwork` (web + API) y `xyonworkapp` (Android), rama `audit/fichaje-hardening`
**Método:** lectura del código (backend, web, app), modelado de amenazas STRIDE, `npm audit`, tests
automáticos (63 backend, 42+ Android), revisión visual de todos los paneles en navegador y contraste
con `docs/compliance/` (auditoría previa del 20/10/2026).
**Límites:** no había PostgreSQL ni Docker en el entorno: los controladores se probaron con Prisma
simulado y no se hizo pentest dinámico. **Esto es una revisión técnica; no sustituye el dictamen de un
abogado/a ni de un pentest externo.**

---

## 1. Seguridad

### 1.1 Lo que está bien (verificado en el código)
- **Sesión:** JWT HS256 fijado en la verificación, cookie `HttpOnly` + `SameSite=Strict` + `Secure`, CSRF
  con cabecera `X-Requested-With`, `tokenVersion` para revocar (cambio de contraseña, MFA, baja, rol
  se relee de la BD en cada petición).
- **Contraseñas:** bcrypt coste 12, política de 12 caracteres, comparación con hash señuelo (sin
  enumeración por tiempo), reset con token aleatorio guardado como hash, 1 h, con enfriamiento y límite
  por IP y por email.
- **MFA TOTP** obligatorio para ADMIN, anti-replay del paso TOTP, códigos de recuperación hasheados,
  secretos cifrados en BD.
- **Autorización por rol y departamento** en fichajes, ajustes, informes, turnos, ficheros (verificado
  endpoint a endpoint); managers no editan sus propios fichajes; último admin protegido.
- **Ficheros:** magic bytes, extensión derivada del contenido, límite 10 MB, nóminas/justificantes cifrados en reposo,
  descarga con comprobación de propiedad, contraseña para abrir nóminas, apertura de justificantes auditada,
  `nosniff` + CSP `sandbox` en los públicos. Sin `eval`, sin SQL dinámico con datos de usuario.
- **Cabeceras:** CSP estricta sin `unsafe-inline` en scripts, HSTS, `frame-ancestors none`, Permissions-Policy.
- **Registro de jornada íntegro:** cadena de hashes por empleado, historial append-only con quién/por qué,
  verificación de integridad para admin.
- **Dependencias:** `npm audit --omit=dev` → **0 vulnerabilidades** en frontend y backend.
- **Android:** HTTPS-only, sin CAs de usuario, `allowBackup=false`, token cifrado con Android Keystore (AES-GCM),
  R8 activo, receptores no exportados salvo el de arranque (acciones del sistema).

### 1.2 Hallazgos

| ID | Severidad | Hallazgo | Estado |
|---|---|---|---|
| SEG-01 | **Media** | La IP "real" se leía de `cf-connecting-ip`, `true-client-ip`, `x-real-ip`, `x-forwarded-for`: cabeceras que cualquier cliente puede inventar si el origen es alcanzable. Permite saltarse los límites de intentos por IP y falsear la IP en la auditoría. | **Corregido** con `TRUSTED_IP_HEADER` (si se define, es la única cabecera leída). **Requiere configurarla en producción** y limitar el origen a tu proxy; sin ella se avisa en el arranque. |
| SEG-02 | **Media** | Segundo factor sin límite por cuenta: el token MFA vale 5 min y los intentos solo se limitaban por IP (falsificable, SEG-01). | **Corregido:** 5 fallos / 5 min por cuenta (`mfaAccountLimiter`). |
| SEG-03 | **Media** | Avisos de llegada tarde: cualquier empleado del departamento podía crearlos, y el destinatario venía del body sin comprobar. | **Corregido** (solo MANAGER/ADMIN, destinatario = dueño del fichaje, auditado). |
| SEG-04 | **Media** | Ajustes de fichaje: aprobación/rechazo no atómicos (doble aprobación) y sin validar la secuencia resultante. | **Corregido** (reclamación atómica + validación). |
| SEG-05 | **Media** | Lagunas de auditoría (repudio): alta de usuarios, **cambios de rol**, cambios de ajustes globales y **borrado de nóminas** no dejaban rastro. | **Corregido** (`USER_CREATED`, `USER_ROLE_CHANGED`, `USER_UPDATED`, `SETTINGS_CHANGED`, `PAYROLL_DELETE`; los ajustes registran solo las claves, no los valores). |
| SEG-06 | Baja-Media | El enlace de recuperación (`/reset-password?token=…&email=…`) acababa completo en el log de accesos (URL y Referer). | **Corregido** (se oculta la query). |
| SEG-07 | Baja | El monitor de errores enviaba mensajes/stack tal cual a un servidor externo (podían llevar emails o tokens). | **Corregido** (se sustituyen emails y tokens largos). El monitor sigue siendo un subencargado: ver 2.2. |
| SEG-08 | Baja | App: caché offline (DataStore) y cola de fichajes sin conexión (con hora y ubicación) en claro dentro del almacenamiento privado. | **Corregido** (cifrado con el mismo Keystore; lo antiguo en claro se descarta/reescribe). |
| SEG-09 | Baja | `PUT /admin/users/:id` con email duplicado devolvía 500. | **Corregido** (409). |
| SEG-10 | Baja | Emails sin normalizar a minúsculas: `Ana@x.es` y `ana@x.es` podían coexistir. | **Corregido:** búsqueda sin distinguir mayúsculas en login, alta, recuperación y administración; los nuevos se guardan en minúsculas y las cuentas antiguas siguen entrando (sin migración). |
| SEG-11 | Baja | Códigos de invitación de 32 bits (8 hex). | **Corregido:** los nuevos son de 48 bits (12 hex); los existentes siguen valiendo. |
| SEG-12 | Baja | Códigos de recuperación MFA: SHA-256 sin sal, 40 bits. | **Corregido:** HMAC con clave derivada del servidor; los códigos antiguos se siguen aceptando hasta usarse. |
| SEG-13 | Baja | `avatarUrl` admite cualquier `https://` (píxel de seguimiento). | **Corregido** en el perfil del usuario (solo `/uploads/public/`). |
| SEG-14 | Info | Sin pinning de certificado (la plantilla está comentada), sin antivirus en subidas, sin verificación de email en el alta (ya figuran en `10-audit-findings.md`: SEC-007/011/040). | Pendiente (producto). |
| SEG-15 | Info | Logs con identificadores de usuario en cada lectura de notificaciones. | **Corregido** (eliminados). |

### 1.3 STRIDE resumido
| Amenaza | Control principal | Riesgo residual |
|---|---|---|
| Spoofing | bcrypt, MFA, cookie HttpOnly, límites por IP/cuenta | SEG-01 si no se configura `TRUSTED_IP_HEADER` |
| Tampering | hash encadenado, historial con motivo, validación de secuencia, locks por empleado | Admin con acceso directo a BD (mitigable con el anclaje externo de la cadena, SEC-064) |
| Repudiation | `AuditLog` append-only con trigger | cubierto tras SEG-05 |
| Information disclosure | cifrado de ficheros, scoping por rol/departamento, CSP | PII en logs del servidor (IP, nombres) bajo política de retención del cliente |
| Denial of service | límites generales y de login, cuerpo 100 kB, 10 MB por fichero | sin WAF; confiar en el proxy |
| Elevation of privilege | roles releídos de BD, último admin protegido, MFA admin | — |

---

## 2. Legalidad (España)

### 2.1 Registro de jornada y normativa laboral

| Requisito | Norma | Estado | Notas de esta revisión |
|---|---|---|---|
| Registro diario con hora de inicio y fin | ET art. 34.9 | ✅ | Fichaje web/app con varios tramos; sin conexión con hora del dispositivo ≤12 h, marcado `APP_OFFLINE` |
| Conservación 4 años y acceso del trabajador | ET 34.9 | ✅ **corregido** | La baja no borra fichajes. **Purga al vencer el plazo** (`retentionService`): desactivada por defecto (`RETENTION_PURGE_ENABLED=true` para activarla; sin activar solo informa en el log de cuántos han vencido). Deja una marca `PURGE` con los hashes para que la verificación de integridad siga siendo válida y borra el historial con datos |
| Fiabilidad / no manipulable | ET 34.9 | ✅ | Cadena de hashes; las correcciones exigen motivo y notifican al empleado |
| Representantes e Inspección | ET 34.9 | 🟡 | Se entrega por informes de la empresa; sin rol de RLT |
| Trabajo a distancia | Ley 10/2021 | ✅ | Modalidad en cada fichaje e informe; no se registra ubicación en casa |
| **Descanso mínimo 12 h y jornada máxima 9 h** | ET 34.3 | 🟡 → **mejorado** | Nuevo: los informes avisan de días de más de 9 h y de descansos < 12 h (informativo; el convenio puede distribuir distinto) |
| **Pausa de 15 min si >6 h** | ET 34.4 | 🟡 **mejorado** | No hay fichaje de pausa, pero los informes avisan de jornadas de más de 6 h seguidas sin una pausa de 15 min (deducida de los fichajes) |
| **Horas extraordinarias** (registro semanal, copia mensual al trabajador) | ET 35.5 | 🟡 **mejorado** | Los informes (que el trabajador puede descargar) estiman las horas extra frente al horario del turno y las suman en el resumen. Es una estimación: la jornada contractual real (convenio, tiempo parcial) la fija la empresa |
| **Festivos** | ET 37.2 / calendario laboral | ✅ **corregido** | Antes cualquier festivo salía como "ausencia sin justificar" en informes y calendario; ahora hay gestión de festivos (Admin → Eventos) |
| Vacaciones | ET 38 | ✅ **corregido** | La pantalla de Ausencias mostraba una norma inventada ("15 días de antelación; los días expiran el 31 de enero") como si fuera política general. Ahora el texto lo fija la empresa (Ajustes → Apariencia) |
| Cierre mensual con acuse del trabajador | buena práctica | ✅ **corregido** | Web y app: el mes cerrado se confirma con «Es correcto»; se guarda el hash del registro y, si luego se corrige, se pide de nuevo. El responsable ve cuántas personas han confirmado (LEG-004) |
| Desconexión digital | LOPDGDD 88 | 🟡 | Recordatorios opcionales y respetan vacaciones/día libre (corregido); la política la define el cliente |

### 2.2 Protección de datos (RGPD / LOPDGDD)

| Tema | Estado | Notas |
|---|---|---|
| Base jurídica y minimización | ✅ | Registro de jornada por obligación legal; ubicación solo al fichar en oficina y solo si la empresa la activa; **borrada a los 30 días**; nunca en teletrabajo |
| Geolocalización laboral (LOPDGDD 90) | 🟡 | Información previa en `/privacidad`; **el cliente debe hacer la EIPD** (plantilla en `docs/compliance/templates`) e informar a la RLT |
| Datos de salud (RGPD 9) | ✅ | Justificantes cifrados; bajas/horas médicas solo la persona y RRHH; aperturas auditadas |
| Derechos ARCO-POL | ✅ | Descarga de datos (JSON) y del registro; rectificación por ajustes; supresión limitada por conservación legal (explicado en `/eliminar-cuenta`); reclamación ante AEPD indicada |
| Decisiones automatizadas (art. 22) | ✅ | Los avisos de retraso los envía una persona |
| Biometría para fichar | ✅ | No se usa (la biometría de la app solo desbloquea el móvil localmente) |
| Cookies (LSSI 22.2) | ✅ | Solo técnicas; fuentes y QR sin terceros |
| Encargado del tratamiento (art. 28) | 🟡 | Falta firmar el DPA con cada cliente |
| **Subencargados / transferencias** | 🟡 **matiz** | La auditoría previa afirma "sin terceros fuera de la UE". Matices: (1) las **notificaciones push web** viajan por los servicios del navegador (Google, Mozilla, Apple): el contenido va cifrado pero hay metadatos; (2) el **monitor de errores central** y el **SMTP** que elija el cliente son subencargados. Deben figurar en el anexo de subencargados y, si procede, en transferencias internacionales (marco de privacidad UE-EEUU) |
| Brechas (33–34) | 🟡 | Procedimiento escrito; falta simulacro |
| Registro de actividades (30) | 🟡 | Plantilla `02-data-map-ropa.md` por completar por el cliente |
| Logs | ✅ **corregido** | El token de recuperación ya no se guarda en el log de accesos |

### 2.3 Pendiente antes de comercializar (no técnico)
1. Firma del DPA y anexo de subencargados (incluir push web, monitor y SMTP).
2. EIPD de geolocalización por cliente que la active; información a la RLT.
3. Revisión por abogado/a de `/privacidad`, aviso legal (datos societarios) y política de retención.
4. Activar la purga a los 4 años (`RETENTION_PURGE_ENABLED=true`) tras revisar convenio y copias de seguridad: las copias antiguas conservarán los datos hasta que rote su retención.
5. Pentest externo y configuración de `TRUSTED_IP_HEADER` en producción.
