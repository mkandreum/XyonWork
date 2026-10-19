# 13 — Guía legal explicada (para producto y para IA)

**Estado:** borrador · **Revisión legal:** obligatoria
**Objetivo:** explicar en lenguaje claro qué obliga la ley, quién es responsable y qué
tiene que hacer Xyon antes de vender.

> No es asesoramiento jurídico. Es una guía de trabajo para producto, ingeniería y
> revisión por abogado/a y DPO.

## 1. La idea clave: dos sombreros

En un SaaS de RRHH hay dos papeles:

| Papel | Quién | Qué decide |
|---|---|---|
| Responsable | Empresa cliente | Para qué se tratan los datos y con qué base jurídica |
| Encargado | Xyon | Cómo se alojan, protegen y operan los datos |

El cliente es el dueño del tratamiento. Xyon es el custodio técnico. Xyon no puede usar
los datos de los empleados para fines propios (marketing, analítica, entrenamiento de
modelos) sin contrato y base jurídica separada.

Consecuencias:

- El cliente debe informar a sus empleados y, si procede, consultar a la representación
  legal.
- Xyon necesita un **DPA** (contrato de encargado) con cada cliente.
- Xyon necesita un **registro de actividades como encargado**.
- Xyon debe asistir en derechos, brechas y DPIA.
- Xyon no queda libre de responsabilidad: el RGPD también obliga al encargado.

## 2. Qué datos son sensibles

| Dato | Nivel | Motivo |
|---|---|---|
| Nombre, email, teléfono | Medio | Identifican |
| Departamento, puesto, rol | Medio | Contexto laboral |
| Fichajes, horarios, correcciones | Alto | Control y evaluación |
| Geolocalización | Alto | Vigilancia/perfilado |
| Nóminas, importes, PDFs | Alto | Económico |
| Justificantes médicos | **Muy alto** | Dato de salud (art. 9 RGPD) |
| Contacto de emergencia | Medio | Dato de tercero |
| Credenciales/tokens | Muy alto | Acceso a todo |

Los datos de salud requieren base específica (art. 9.2.b RGPD: obligaciones laborales y de
seguridad social, normalmente), minimización y acceso restringido. No guardes diagnósticos
si basta con “apto/no apto” o con el parte. No los uses para evaluar desempeño.

## 3. Bases jurídicas: el consentimiento no es la solución mágica

| Base | Cuándo usar | Ejemplo |
|---|---|---|
| Contrato | Gestión de la relación laboral | Altas, vacaciones, nómina |
| Obligación legal | Ley laboral/fiscal | Registro de jornada, nóminas |
| Interés legítimo | Seguridad, fraude, comunicaciones | Logs, control de accesos |
| Consentimiento | Opciones libres y específicas | Push, marketing |
| Intereses vitales | Emergencia | Contacto de emergencia |

En el trabajo hay subordinación: el consentimiento rara vez es libre. Para lo esencial
(fichar, nómina, control horario) usa contrato u obligación legal. Para geolocalización,
no te apoyes solo en consentimiento: justifica necesidad y proporcionalidad.

## 4. Documentos obligatorios o imprescindibles

### 4.1 DPA

Contrato cliente-Xyon. Debe cubrir:

- objeto, duración, naturaleza y finalidad;
- datos e interesados;
- instrucciones;
- confidencialidad;
- seguridad;
- subencargados;
- derechos;
- brechas;
- DPIA;
- devolución/borrado;
- auditoría;
- transferencias;
- responsabilidad.

### 4.2 RoPA

Inventario de tratamientos. Para cada actividad:

- finalidad;
- base jurídica;
- categorías de datos e interesados;
- destinatarios;
- transferencias;
- retención;
- medidas de seguridad.

### 4.3 Avisos y textos

- aviso legal LSSI;
- política de privacidad web;
- política de cookies;
- términos y condiciones;
- aviso de privacidad para empleados;
- política de retención;
- procedimiento de derechos;
- lista de subencargados;
- Data Safety de Google Play.

### 4.4 DPIA

Obligatoria si hay alto riesgo. En tu producto:

- geolocalización;
- datos de salud;
- monitorización/evaluación;
- transferencias relevantes.

Debe analizar necesidad, proporcionalidad, riesgos y medidas. Si el riesgo residual es
alto, se consulta a la AEPD antes.

### 4.5 Política de retención

| Dato | Plazo |
|---|---|
| Registro de jornada | 4 años |
| Nóminas | Referencia laboral/fiscal; confirmar convenio (habitual 4 años) |
| Datos de empleado | Durante la relación laboral |
| Tras baja | Bloqueo y conservación solo por obligación legal |
| Justificantes médicos | Mínimo necesario |
| Backups | 30–90 días + retención legal |
| Logs | 6–12 meses |
| Auditoría | 1 año mínimo |

El derecho de supresión no permite borrar fichajes/nóminas antes de su plazo legal. Se
bloquean, no se destruyen.

## 5. Registro de jornada

Obligación del cliente (empresa), no de Xyon. Pero Xyon debe dar una herramienta que
permita cumplir.

Exigencias:

- registro diario de inicio y fin;
- conservación 4 años;
- acceso del trabajador, representantes e inspección;
- registro fiable y no manipulable;
- jornada real, horas extras, parciales, teletrabajo;
- correcciones trazables.

Gaps actuales de la app:

- no hay acceso específico del trabajador;
- no hay acceso para representantes;
- no hay retención de 4 años;
- no hay registro inmutable;
- no hay cierre mensual ni acuse;
- no hay zona horaria/DST explícita;
- el borrado de usuario puede eliminar fichajes por cascada;
- no hay texto informativo ni consulta a representantes.

## 6. Geolocalización y vigilancia

Requisitos:

- necesidad: ¿es imprescindible?;
- proporcionalidad: no vigilancia continua;
- transparencia: informar;
- consulta con representantes;
- retención corta;
- acceso restringido;
- alternativa sin GPS;
- DPIA.

Si se puede fichar sin GPS, ofrece esa opción. No guardes rutas ni ubicación fuera de
horario. No uses la ubicación para evaluar desempeño.

## 7. Derechos de los empleados

| Derecho | Qué implica |
|---|---|
| Acceso | Ver sus datos |
| Rectificación | Corregir datos/fichajes |
| Supresión | Borrar si no hay obligación legal |
| Limitación | Bloquear mientras se discute |
| Portabilidad | Exportar datos |
| Oposición | A interés legítimo |
| Decisiones automatizadas | Revisión humana si aplica |

Plazo: 1 mes (prorrogable 2). Verificar identidad y documentar.

Hoy no hay flujo completo. El borrado de usuario es físico y en cascada; debe pasar a
bloqueo/anonimización cuando haya retención legal.

## 8. Seguridad

El RGPD exige medidas apropiadas al riesgo (art. 32):

- MFA para administradores;
- mínimo privilegio;
- cifrado en tránsito y reposo;
- backups cifrados, offsite y restore probado;
- auditoría inmutable;
- gestión de vulnerabilidades;
- antivirus en documentos;
- formación;
- respuesta a incidentes;
- proveedores con DPA.

Fortalezas actuales: HTTPS, HSTS, CSP, rate limiting, bcrypt, controles de propiedad,
Docker no-root, Keystore Android.

Gaps: MFA, auditoría inmutable, backups completos, revocación de sesión, JWT web en
`localStorage`.

## 9. Brechas

- Encargado → responsable: sin dilación indebida.
- Responsable → AEPD: 72 h si hay riesgo.
- Responsable → afectados: si riesgo alto.
- Documentar siempre, aunque no se notifique.

## 10. LSSI, cookies y términos

- Aviso legal con razón social, NIF, domicilio, email, teléfono.
- Condiciones generales.
- Política de cookies.
- Precios y proceso de contratación.
- Comunicaciones comerciales con baja.
- Propiedad intelectual.

`localStorage` técnico puede estar exento de consentimiento, pero debe explicarse. Si
añades analítica, publicidad, mapas o vídeos, necesitas consentimiento.

## 11. Proveedores y transferencias

Cada proveedor con datos personales necesita DPA. Fuera de la UE: SCC/TIA o evitar.

Riesgos detectados:

- Google Fonts (IP a Google);
- ui-avatars.com (nombre a tercero).

Solución: self-host de fuentes y avatares locales. Revisar hosting, SMTP, backups, push,
DNS y Google Play. Preferir UE.

## 12. Google Play

- Política de privacidad pública.
- Data Safety.
- Justificar permisos.
- Eliminación de cuenta.
- Cifrado en tránsito.
- No logs de datos personales.

## 13. Otras normas

- **AI Act:** no hay IA hoy. Si añades scoring/predicción, revisar.
- **RGPD art. 22:** decisiones automatizadas con efectos significativos.
- **NIS2:** evaluar; clientes esenciales exigirán medidas.
- **DORA:** clientes financieros.
- **CRA:** software/APK; evaluar antes de 2027.
- **ISO 27001/SOC 2:** no leyes, pero exigidas en enterprise.
- **ENS:** sector público.

## 14. Riesgos de no cumplir

- Sanciones AEPD (hasta 20 M € o 4 % global).
- Sanciones LISOS por registro de jornada.
- Pérdida de clientes.
- Nulidad de pruebas en despidos.
- Reclamaciones de empleados.
- Daño reputacional.
- Responsabilidad contractual.

## 15. Orden práctico

1. Definir roles.
2. RoPA y retención.
3. DPA, avisos, términos y cookies.
4. DPIA geolocalización/salud.
5. Registro de jornada completo.
6. Derechos.
7. Seguridad: MFA, auditoría, backups, incidentes.
8. Proveedores y transferencias.
9. Play Store.
10. Contratos comerciales y seguro.

## 16. Frase resumen

**El cliente decide el “para qué”; Xyon decide el “cómo” técnico y debe demostrar que lo
hace con seguridad, contratos, registros y capacidad de restauración.**
