# 02 — Mapa de datos y registro de actividades (RoPA)

**Estado:** borrador · **Revisión legal:** pendiente
**Base:** `backend/prisma/schema.prisma`, controladores, frontend y app Android

> El RoPA es obligación del responsable (cliente) y el encargado debe mantener un registro
> de las actividades realizadas por su cuenta (art. 30.2 RGPD). Este documento sirve como
> plantilla y como inventario técnico.

## 1. Roles

| Escenario | Responsable | Encargado | Observaciones |
|---|---|---|---|
| SaaS alojado por Xyon | Cliente | Xyon | Xyon aloja, opera, da soporte y backups |
| Self-hosted en infraestructura del cliente | Cliente | Cliente (Xyon solo soporte) | Xyon no debería acceder a datos sin instrucciones |
| Soporte remoto | Cliente | Xyon | Acceso temporal, registrado y con NDA |
| Xyon usa datos para marketing/analítica | Xyon | — | Requiere base jurídica propia; evitar |

## 2. Interesados

- Empleados del cliente.
- Mandos/manager del cliente.
- Administradores de RRHH del cliente.
- Personas de contacto del cliente (facturación, soporte).
- Candidatos, solo si se activa un módulo de selección (no existe actualmente).
- Familiares/contactos de emergencia, si se rellena ese campo.

## 3. Inventario de datos

| Categoría | Datos | Origen | Finalidad | Base jurídica propuesta | Destinatarios | Sensibilidad |
|---|---|---|---|---|---|---|
| Identificación | Nombre, email, teléfono, dirección, contacto de emergencia, avatar | Empleado/Admin | Gestión de personal, contacto, emergencias | Contrato / interés legítimo / consentimiento para emergencia | Admin, manager autorizado | Media |
| Empleo | Departamento, puesto, rol, fecha de alta, estado activo | Admin | Organización, permisos, nómina | Contrato / obligación legal | Admin, manager | Media |
| Credenciales | Hash bcrypt, token de reset, intentos de login | Usuario | Autenticación y seguridad | Contrato / interés legítimo | TI/Admin | Alta |
| Fichajes | Tipo entrada/salida, timestamp, departamento, latitud, longitud, precisión | Empleado/app | Registro de jornada, control horario | Obligación legal (ET 34.9) / contrato | Empleado, manager, admin, inspección | Alta (geolocalización) |
| Correcciones de fichaje | Timestamp original/solicitado, motivo, estado, manager, fechas | Empleado/manager | Corrección trazable | Obligación legal / contrato | Empleado, manager, admin | Alta |
| Avisos de puntualidad | Fecha, fichaje, manager, justificación | Manager/empleado | Gestión de incidencias | Contrato / interés legítimo | Empleado, manager, admin | Media |
| Vacaciones/ausencias | Tipo, fechas, días/horas, estado, justificante | Empleado | Gestión de ausencias | Contrato / obligación legal | Empleado, manager, admin | Alta si salud |
| Justificantes médicos | PDF/imagen, posible diagnóstico o parte | Empleado | Acreditar ausencia | Art. 9.2.b / obligación laboral | Manager autorizado, admin, RRHH | **Especial (salud)** |
| Nóminas | Mes, año, importe, PDF, PDF firmado | Admin/empleado | Pago y registro | Obligación legal / contrato | Empleado, admin, gestoría | Alta |
| Beneficios | Días/vacaciones, horas extras, bajas, ausencias | Admin | Gestión de beneficios | Contrato / convenio | Empleado, admin | Media |
| Noticias/eventos | Contenido, imágenes | Admin | Comunicación interna | Interés legítimo | Empleados | Baja |
| Notificaciones | Título, mensaje, leído | Sistema | Avisos | Contrato / interés legítimo | Empleado | Baja |
| Push | Endpoint, claves, expiración | Dispositivo | Notificaciones | Consentimiento | Proveedor push | Media |
| Invitaciones | Código, usado por, expiración | Admin | Alta de empleados | Contrato | Admin | Media |
| Configuración | Nombre de empresa, logo, colores, plantillas, SMTP | Admin | Personalización y comunicaciones | Contrato | Admin | Media (SMTP: alta) |
| Auditoría | Usuario, acción, recurso, IP, user agent, fecha | Sistema | Seguridad y trazabilidad | Interés legítimo / obligación legal | Admin/seguridad | Alta |
| Backups | Copia de BD y archivos | Sistema | Continuidad | Interés legítimo / obligación legal | Xyon/servicio backup | Alta |
| Logs | IP, ruta, errores, email enmascarado | Sistema | Seguridad y diagnóstico | Interés legítimo | TI | Media |

## 4. Flujos de datos

```
Empleado (web/Android)
        │ HTTPS + JWT
        ▼
Backend Express ──► PostgreSQL (datos estructurados)
        │                 │
        ├──► uploads/private (nóminas, justificantes)
        ├──► uploads/public (logos, avatares)
        ├──► SMTP (emails)
        ├──► push service (Web Push / FCM si se añade)
        └──► backups (BD + uploads)
```

Terceros detectados:

- Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`) desde `index.html`.
- `ui-avatars.com` como avatar por defecto y en ajustes.
- Servicio SMTP configurado por el cliente.
- Servicio push del navegador (endpoint del usuario).
- Hosting/Coolify, DNS/TLS, backups (a definir).
- Google Play (distribución Android).

## 5. Retención propuesta

| Dato | Plazo | Justificación | Estado |
|---|---|---|---|
| Registro de jornada | 4 años | ET art. 34.9 / RDL 8/2019 | `No implementado` |
| Nóminas y justificantes de pago | 4 años (referencia laboral/fiscal; confirmar convenio) | Obligaciones laborales/fiscales | `No implementado` |
| Datos de empleado activo | Durante la relación laboral | Contrato | `Parcial` |
| Datos tras baja | Bloqueo y conservación solo por obligación legal; luego supresión/anonimización | RGPD/LOPDGDD | `No implementado` |
| Justificantes médicos | Mínimo necesario; revisar con cliente | Minimización | `No definido` |
| Geolocalización | Mínimo necesario; valorar no almacenar precisión | Minimización | `No definido` |
| Logs de seguridad | 6–12 meses | Seguridad | `No definido` |
| Auditoría | 1 año (mínimo), ampliable | Trazabilidad | `No definido` |
| Backups | 30–90 días + retención legal | Continuidad | `No definido` |
| Candidatos | 1 año si se implanta selección | Expectativa | `No aplica` |
| Cookies/localStorage | Sesión y preferencias; no esenciales con consentimiento | LSSI | `Parcial` |

> Los plazos exactos deben validarse con el convenio colectivo, la normativa fiscal y el
> criterio del cliente. La retención legal puede limitar el derecho de supresión.

## 6. Minimización y recomendaciones

1. **Geolocalización**: hacerla opcional por configuración; no guardar coordenadas si no
   se usa para validar presencia; redondear precisión; retención corta.
2. **Salud**: no almacenar diagnóstico; separar justificante en acceso restringido;
   permitir que solo RRHH autorizado lo vea, no el manager directo si no es necesario.
3. **Contacto de emergencia**: campo opcional y con base clara; no usar para marketing.
4. **Dirección/teléfono**: opcionales; evitar recogida masiva.
5. **Avatares**: sustituir `ui-avatars.com` por generación local o iniciales; evitar
   enviar nombres a terceros.
6. **Fuentes**: self-host de Google Fonts para evitar transferencia de IP.
7. **Logs**: enmascarar email, no volcar cuerpos de request, limitar retención.
8. **Auditoría**: no guardar contenido de documentos; solo metadatos.
9. **Exportaciones**: cifradas y con caducidad; registrar quién descarga.
10. **Datos de prueba**: nunca usar datos reales en desarrollo; anonimizar.

## 7. Derechos de los interesados

| Derecho | Cómo se atiende hoy | Gap |
|---|---|---|
| Acceso | Perfil propio y descargas | No hay export completo por empleado |
| Rectificación | Perfil y admin | Fichajes históricos requieren corrección trazable |
| Supresión | Borrado de usuario en admin | Borra en cascada; no contempla retención legal ni anonimización |
| Limitación | No existe | Implementar bloqueo |
| Portabilidad | No existe | Export estructurado |
| Oposición | No existe | Procedimiento |
| Decisiones automatizadas | No aplica | Reevaluar si se añade IA |

Procedimiento mínimo:

1. Canal de contacto y verificación de identidad.
2. Plazo de un mes (prorrogable dos meses).
3. Registro de la solicitud.
4. Coordinación cliente/Xyon: el cliente decide, Xyon ejecuta.
5. Respuesta documentada.
6. Excepciones por obligación legal o derechos de terceros.

## 8. DPIA (evaluación de impacto)

Candidatas a DPIA:

- Geolocalización de fichajes.
- Datos de salud en justificantes.
- Monitorización de productividad o asistencia (si se amplía).
- Evaluación o scoring de empleados (si se añade).
- Transferencias internacionales a países sin adecuación.

Contenido mínimo de la DPIA:

- descripción sistemática del tratamiento y finalidad;
- necesidad y proporcionalidad;
- evaluación de riesgos para derechos y libertades;
- medidas para mitigarlos;
- consulta al DPO y, si procede, a representantes;
- revisión y aprobación.

Ver plantilla en [`templates/DPIA-geolocalizacion.md`](templates/DPIA-geolocalizacion.md).

## 9. Transferencias internacionales

Revisar cada proveedor:

- ubicación del hosting y de las réplicas;
- backups;
- SMTP;
- push;
- DNS/CDN;
- Google Fonts/ui-avatars;
- soporte y acceso remoto;
- herramientas de desarrollo con datos reales.

Mecanismos: decisión de adecuación, SCC 2021/914 + TIA, o evitar la transferencia.
Documentar en `08-vendors-subprocessors.md`.

## 10. Registro de actividades (plantilla)

Ver [`templates/registro-actividades.csv`](templates/registro-actividades.csv).

Columnas mínimas:

- actividad;
- finalidad;
- base jurídica;
- categorías de interesados;
- categorías de datos;
- destinatarios;
- transferencias;
- plazo de conservación;
- medidas de seguridad;
- responsable/encargado;
- sistema fuente.
