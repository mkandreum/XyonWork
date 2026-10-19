# 01 — Normativa aplicable y obligaciones

**Estado:** borrador · **Revisión legal:** pendiente
**Mercado inicial:** España/UE · **Modelo:** SaaS B2B con datos de empleados

> Este documento identifica normas y obligaciones. No sustituye el dictamen de un
> abogado/a. La aplicabilidad final depende de la sociedad vendedora, los contratos, el
> hosting, los clientes y el convenio colectivo de cada empresa.

## 1. Matriz de aplicabilidad

| Norma | Ámbito | ¿Aplica? | Obligaciones principales | Estado |
|---|---|---|---|---|
| **RGPD (UE) 2016/679** | Protección de datos personales | Sí | Base jurídica, información, derechos, seguridad, DPA, brechas, RoPA, DPIA, transferencias | `Pendiente` |
| **LOPDGDD (LO 3/2018)** | Desarrollo español del RGPD | Sí | Derechos digitales, régimen sancionador, DPO, bloqueo, datos de trabajadores | `Pendiente` |
| **LSSI-CE (Ley 34/2002)** | Servicios de la sociedad de la información, cookies, comunicaciones comerciales | Sí | Información del prestador, condiciones, cookies, comunicaciones | `Pendiente` |
| **ePrivacy (Dir. 2002/58/CE)** | Cookies y comunicaciones electrónicas | Sí | Consentimiento para no esenciales, información clara | `Parcial` |
| **ET art. 34.9 + RDL 8/2019** | Registro de jornada | Sí | Registro diario de inicio/fin, conservación 4 años, acceso trabajador/representantes/inspección | `Parcial` |
| **Ley 10/2021 (trabajo a distancia)** | Trabajo remoto | Evaluar | Registro de jornada, desconexión digital, prevención, control proporcional | `Pendiente` |
| **ET y convenio colectivo** | Relación laboral | Sí | Información, consulta, vigilancia proporcional, derechos de representación | `Pendiente` |
| **LISOS (RDL 5/2000)** | Infracciones y sanciones sociales | Sí | Sanciones por incumplir registro de jornada y obligaciones laborales | `Informativo` |
| **RGPD arts. 9 y 35; LOPDGDD** | Datos de salud y geolocalización | Sí | Base específica, minimización, DPIA, acceso restringido | `No cumple` |
| **Reglamento (UE) 2024/1689 (AI Act)** | Sistemas de IA | Evaluar | Clasificación, transparencia, evaluación, documentación | `No aplica por ahora` |
| **NIS2 (Dir. 2022/2555) y transposición ES** | Ciberseguridad de entidades esenciales/importantes | Evaluar | Gestión de riesgos, notificación, cadena de suministro | `Pendiente` |
| **DORA (UE) 2022/2554** | Resiliencia de entidades financieras | Indirecta | Si el cliente es financiero, exigirá contratos y controles | `Pendiente` |
| **CRA (UE) 2024/2847** | Productos con elementos digitales | Evaluar | Seguridad por diseño, vulnerabilidades, soporte | `Pendiente` |
| **TRLGDCU (RDL 1/2007)** | Consumidores | Solo B2C | Información, garantías, desistimiento | `No aplica si B2B` |
| **Ley 18/2022 (Crea y Crece)** | Facturación electrónica B2B | Evaluar | Factura electrónica según calendario | `Pendiente` |
| **RGPD/ley de propiedad intelectual** | Software, OSS, marcas | Sí | Licencias, atribución, titularidad, dominio | `Pendiente` |
| **Google Play Policies** | Distribución Android | Sí | Data Safety, privacidad, permisos, eliminación de cuenta | `Pendiente` |
| **EN 301 549 / WCAG 2.2 AA** | Accesibilidad | Evaluar | Accesibilidad si clientes públicos o exigencia contractual | `No evaluado` |
| **ISO/IEC 27001, SOC 2, ISO 27701** | Certificación voluntaria | Comercial | Se exigirá en enterprise; no es ley | `No iniciado` |
| **ENS** | Sector público español | Evaluar | Medidas de seguridad si se vende a administraciones | `No evaluado` |

## 2. RGPD y LOPDGDD

### 2.1 Roles

- **Cliente** (empresa contratante): responsable del tratamiento de los datos de sus
  empleados.
- **Xyon**: encargado del tratamiento cuando aloja y opera la plataforma.
- Si Xyon accede a datos para soporte, sigue siendo encargado y necesita instrucciones,
  confidencialidad y registro.
- Si Xyon usara datos para fines propios (analítica, marketing, benchmarking), sería
  responsable de ese tratamiento y necesitaría base jurídica separada. **No hacerlo sin
  revisión legal.**

### 2.2 Principios y obligaciones

| Obligación | Evidencia necesaria | Estado |
|---|---|---|
| Licitud, lealtad y transparencia | Aviso de privacidad, base jurídica por finalidad | `Pendiente` |
| Limitación de finalidad | RoPA y contrato | `Pendiente` |
| Minimización | Campos opcionales, geolocalización proporcional | `Parcial` |
| Exactitud | Rectificación de datos y fichajes | `Parcial` |
| Limitación del plazo | Política de retención y borrado | `No cumple` |
| Integridad y confidencialidad | Medidas art. 32 | `Parcial` |
| Responsabilidad proactiva | RoPA, DPIA, políticas, evidencias | `No cumple` |
| Protección desde el diseño y por defecto | Decisiones documentadas | `Parcial` |
| Contrato de encargado (art. 28) | DPA firmado | `No cumple` |
| Registro de actividades (art. 30) | RoPA | `No cumple` |
| Derechos (arts. 15–22) | Procedimiento y herramientas | `No cumple` |
| Brechas (arts. 33–34) | Runbook y registro | `No cumple` |
| DPIA (art. 35) | DPIA geolocalización/salud | `No cumple` |
| Transferencias internacionales | SCC/TIA o evitarlas | `Pendiente` |
| DPO | Evaluar obligatoriedad | `Pendiente` |
| Confidencialidad del personal | Cláusulas y formación | `Pendiente` |

### 2.3 Datos de salud

Los justificantes de ausencia por enfermedad o horas médicas pueden contener datos de
salud (art. 9 RGPD). Requisitos:

- Base jurídica específica (art. 9.2.b, obligaciones laborales/seguridad social, o
  consentimiento solo si es válido en el contexto laboral; normalmente no lo es).
- Minimización: no almacenar diagnóstico si no es necesario; bastar con "apto/no apto" o
  justificante.
- Acceso restringido: no todo el equipo ni todos los managers.
- Retención limitada y borrado seguro.
- DPIA y medidas reforzadas.

### 2.4 Geolocalización

Los fichajes guardan latitud, longitud y precisión (`Fichaje` en
`backend/prisma/schema.prisma`). Implica:

- Necesidad y proporcionalidad: ¿es imprescindible para el control horario o basta con
  fichaje sin GPS?
- Información previa y consulta con representantes.
- DPIA probable.
- Alternativa sin geolocalización cuando no sea necesaria.
- Retención corta y acceso restringido.
- No usar para vigilancia continua ni para evaluar desempeño.

### 2.5 Decisiones automatizadas

La asignación de turnos y recordatorios es determinista. Si en el futuro se añade
puntuación, predicción o decisiones que afecten significativamente al trabajador, hay que
evaluar el art. 22 RGPD y el AI Act.

## 3. LSSI-CE y cookies

- publicar datos del prestador: denominación social, NIF, domicilio, email, teléfono y
  datos registrales;
- condiciones generales y proceso de contratación;
- política de cookies;
- consentimiento para cookies no esenciales;
- información sobre comunicaciones comerciales y baja.

El producto usa `localStorage` para sesión, tema y versión de assets. Si solo es
estrictamente necesario para prestar el servicio, puede estar exento de consentimiento,
pero debe explicarse. Si se añade analítica, publicidad o mapas embebidos, hará falta
consentimiento.

**Riesgo detectado:** `index.html` carga Google Fonts desde `fonts.googleapis.com` y el
backend genera avatares con `ui-avatars.com`. Son peticiones a terceros que pueden
implicar IP y nombre del empleado. Ver `08-vendors-subprocessors.md`.

## 4. Registro de jornada

Obligación principal: art. 34.9 ET y RDL 8/2019. Detalle en
[`05-registro-horario.md`](05-registro-horario.md).

Resumen:

- registro diario de hora de inicio y fin;
- conservación 4 años;
- accesible al trabajador, representantes legales e inspección;
- debe ser fiable y no manipulable;
- las correcciones deben quedar trazadas;
- se recomienda consulta con representantes y comunicación a los trabajadores.

## 5. Trabajo a distancia

Si el cliente usa teletrabajo:

- Ley 10/2021: acuerdo de trabajo a distancia, derecho a desconexión digital, prevención
  de riesgos, control horario;
- el registro de jornada sigue aplicando;
- la geolocalización debe ser proporcionada y no invasiva;
- información y consulta con representantes.

## 6. IA, NIS2, DORA y CRA

- **AI Act:** no hay IA en el producto actual. Si se añade, clasificar el sistema y
  documentar transparencia, datos de entrenamiento, supervisión humana y evaluación.
- **NIS2:** evaluar si Xyon o sus clientes entran en el ámbito. Aunque no aplique
  directamente, los clientes esenciales exigirán medidas y notificación de incidentes.
- **DORA:** si se vende a bancos/aseguradoras, preparar contratos con requisitos de
  resiliencia, auditoría y salida.
- **CRA:** la app Android y el software distribuido pueden entrar en el ámbito. Evaluar
  antes de 2027; mantener gestión de vulnerabilidades y soporte.

## 7. Propiedad intelectual y OSS

- No hay `LICENSE` en los repositorios revisados. Definir licencia comercial y
  titularidad.
- Auditar licencias de dependencias (`npm`, Gradle) y cumplir atribuciones.
- Registrar marca/dominio `xyonwork.com` y variantes.
- Los contratos deben aclarar titularidad del software, datos del cliente, feedback y
  derechos de uso.
- No incluir código de terceros incompatible con uso comercial.

## 8. Google Play y app Android

- Política de privacidad pública y accesible.
- Data Safety: qué datos recoge/comparte la app, cifrado, eliminación.
- Permisos: ubicación, notificaciones, alarmas exactas, biometría. Justificar cada uno.
- Eliminación de cuenta dentro de la app o vía web.
- Seguridad de datos: token en Keystore, HTTPS, no logs de datos personales.
- Si se usa FCM, declarar el proveedor y la transferencia.
- Target SDK y requisitos de permisos vigentes.

## 9. Accesibilidad y sector público

- Si se vende a administraciones, EN 301 549 y WCAG 2.2 AA suelen ser exigibles.
- Aunque no sea obligatorio para B2B privado, mejorar accesibilidad reduce riesgo y abre
  concursos.
- Auditoría pendiente.

## 10. Documentos legales mínimos para vender

1. Aviso legal/LSSI de la web.
2. Política de privacidad de la web.
3. Política de cookies.
4. Términos y condiciones del servicio.
5. DPA (encargado del tratamiento).
6. Anexo de medidas de seguridad.
7. Lista de subencargados.
8. Aviso de privacidad para empleados del cliente (modelo).
9. Política de retención y borrado.
10. Procedimiento de derechos.
11. Plan de respuesta a incidentes.
12. SLA/soporte.
13. Política de backups y continuidad.
14. Data Safety de Google Play.
15. Contrato de confidencialidad para soporte.

## 11. Preguntas para el abogado/a

- ¿Xyon es encargado o corresponsable en algún flujo?
- ¿Qué base jurídica y plazo de conservación aplican a fichajes, nóminas y justificantes?
- ¿Es obligatorio DPO para Xyon? ¿Y para los clientes?
- ¿La geolocalización exige DPIA y consulta previa?
- ¿Cómo se tratan datos de salud sin almacenar diagnóstico?
- ¿Qué cláusulas de transferencia aplican a hosting/SMTP/push fuera de la UE?
- ¿Qué responsabilidad civil y seguro necesita Xyon?
- ¿Cómo se documenta el derecho de supresión frente a la retención laboral?
- ¿Qué régimen de cookies aplica a localStorage y service workers?
- ¿Qué exigirá un cliente enterprise (DPA, SCC, auditoría, ISO 27001)?
