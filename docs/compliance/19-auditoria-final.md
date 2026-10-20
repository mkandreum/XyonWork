# 19 — Auditoría final legal y de seguridad (legislación española)

**Fecha:** 2026-10-20 · **Alcance:** XyonEmpleados (web + API + copias) y XyonEmpleadosApp 7.1
**Método:** revisión del código y pruebas automáticas contra la base de datos real (PostgreSQL 15
temporal), navegador y compilación Android. **No sustituye** al dictamen de un abogado/a ni a un
pentest externo.

## 1. Resultado

La aplicación cumple **en lo técnico** los requisitos legales principales para comercializarse en
España. Lo que falta es sobre todo **documental o contractual** (firmas, datos societarios, DPIA
del cliente) y de **proceso** (formación, revisión de accesos, pentest).

| Estado de los 82 hallazgos (`10-audit-findings.md`) | Nº |
|---|---|
| Resueltos | 25 |
| Parciales (falta revisión legal, firma o configuración del cliente) | 27 |
| No cumple (mejoras técnicas y de proceso; ninguna bloquea la venta, ver §4) | 13 |
| Pendientes de despliegue, no evaluados (infraestructura real) o higiene P3 | 17 |

## 2. Requisitos legales y cómo los cumple la app

| Requisito | Norma | Estado | Evidencia |
|---|---|---|---|
| Registro diario de inicio y fin de jornada | ET art. 34.9 (RDL 8/2019) | ✅ | Fichaje web/app; varios tramos por día |
| Conservación 4 años | ET art. 34.9 | ✅ | La baja de usuario ya no borra fichajes (ADR-014) |
| Registro fiable y no manipulable | ET art. 34.9; doctrina TS | ✅ | Historial append-only, cadena de hashes, verificación (`/admin/fichajes/integrity`) |
| Correcciones trazables | ET art. 34.9 | ✅ | Solicitud de ajuste → aprobación; quién/cuándo/por qué en `FichajeHistory` |
| Acceso del trabajador a su registro | ET art. 34.9 | ✅ | Web: Calendario → Mi registro; app: icono en Calendario (PDF/CSV) |
| Acceso de representantes e Inspección | ET art. 34.9 | 🟡 | Informes por departamento/persona; falta rol específico de RLT (se entrega vía empresa) |
| Registro del trabajo a distancia | Ley 10/2021 art. 14 | ✅ | Interruptor Oficina/Casa; modalidad en informes |
| Hora correcta | — | ✅ | `TZ=Europe/Madrid` (configurable, Canarias) |
| Fichajes sin cobertura | — | ✅ | Cola en el móvil; servidor acepta ≤12 h, marca `APP_OFFLINE` |
| Información al interesado | RGPD arts. 13–14 | 🟡 | `/privacidad` + aviso en el registro; texto final del cliente |
| Base jurídica y minimización | RGPD arts. 5–6 | ✅ | Ubicación solo en oficina, borrada a 30 días; nunca en teletrabajo |
| Datos de salud | RGPD art. 9; LOPDGDD art. 9 | ✅ | Justificantes cifrados; médicos solo persona + RRHH; aperturas auditadas |
| Derechos de acceso y portabilidad | RGPD arts. 15, 20 | ✅ | Descargar mis datos (JSON) en web y app |
| Rectificación, supresión, limitación | RGPD arts. 16–18 | ✅ | Perfil, ajustes de fichaje, baja con bloqueo y conservación legal |
| Encargado del tratamiento | RGPD art. 28 | 🟡 | Borrador de DPA (`docs/legal/01`); falta firma |
| Seguridad del tratamiento | RGPD art. 32 | ✅ | MFA admins, cookie HttpOnly, CSRF, CSP estricta, cifrado de ficheros y copias, auditoría |
| Registro de actividades | RGPD art. 30 | 🟡 | `02-data-map-ropa.md` + plantilla |
| Evaluación de impacto | RGPD art. 35 | 🟡 | Plantilla DPIA de geolocalización; la firma el cliente |
| Brechas | RGPD arts. 33–34 | 🟡 | Procedimiento `07-incident-response.md`; falta simulacro |
| Videovigilancia/geolocalización en el trabajo | LOPDGDD arts. 89–90 | ✅ | Solo al fichar en oficina, informada, proporcional |
| Desconexión digital | LOPDGDD art. 88 | 🟡 | Texto informativo; la política la fija el cliente |
| Cookies | LSSI art. 22.2 | ✅ | Solo técnicas, sin terceros (`/cookies`) |
| Aviso legal del prestador | LSSI art. 10 | 🟡 | Borrador; faltan datos societarios |
| Transferencias internacionales | RGPD cap. V | ✅ | Sin terceros fuera de la UE (fuentes y avatares propios; sin Firebase) |
| Eliminación de cuenta (Google Play) | Política de Play | ✅ | `/eliminar-cuenta` y respuestas Data Safety |

## 3. Seguridad verificada con pruebas

| Área | Pruebas | Resultado |
|---|---|---|
| Migraciones (BD existente y nueva) | 21 | ✅ |
| Nóminas: contraseña, cifrado, rotación de clave | 18 + 3 | ✅ |
| Identidad: cookie, CSRF, MFA, replay, revocación, límites | 33 | ✅ |
| Registro de jornada: historial, integridad, manipulación externa | 14 | ✅ |
| Export completo y restauración (frase errónea, fichero manipulado) | 6 | ✅ |
| Copias restic (cifrado, incremental, offsite, restore) | 17 | ✅ |
| Backend unitarias (TOTP RFC 6238, cifrado, secretos) | 8 | ✅ |
| Android unitarias (servidor, informes, planificación) | 42 | ✅ |
| CSP estricta en navegador (sin violaciones) | — | ✅ |

## 4. Pendiente

**Antes de vender (no técnico):** firma del DPA con cada cliente; datos societarios en aviso legal;
DPIA de geolocalización si el cliente la activa; revisión legal de `docs/legal/`; Data Safety en
Play Console; contratar o designar DPD si procede.

**Técnico, recomendado (P1/P2):** verificación de email (SEC-007), contraseñas filtradas
(SEC-008), antivirus de subidas (SEC-011), Play Integrity (SEC-024), pinning (SEC-040),
pentest externo (SEC-015), cierre mensual del registro con acuse del trabajador (LEG-004),
purga al vencer la retención (LEG-005), anclar la cadena de fichajes (SEC-064).

**Proceso (ISO 27001 / clientes grandes):** formación, revisión trimestral de accesos, gestión de
cambios, política de versiones de la app (SEC-021/022/023/026), licencia del software (LEG-017).
