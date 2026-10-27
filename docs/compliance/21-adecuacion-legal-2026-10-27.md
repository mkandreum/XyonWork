# 21 — Adecuación legal para la venta (2026-10-27)

**Alcance:** XyonWork (web + API) y XyonWorkApp 7.9. Continúa `docs/AUDITORIA_SEGURIDAD_LEGAL_2026-10-21.md`.
Revisión técnica: **no sustituye** el dictamen de un abogado/a.

## Hallazgos nuevos y corrección

| ID | Gravedad | Hallazgo | Norma | Corrección |
|---|---|---|---|---|
| LEG-030 | Alta | La ubicación se guardaba en todo fichaje en oficina aunque la empresa no hubiera configurado nada (la web la pedía siempre desde el cambio de geolocalización web; la app también). Contradecía el aviso «solo si la empresa la activa». | RGPD 5.1.c; LOPDGDD 90 | Política de ubicación (`locationPolicyService`): general → departamento → persona, por modalidad oficina/teletrabajo. El servidor **descarta** las coordenadas si no aplica; web y app ni las piden. Aviso previo junto al botón de fichar. Panel **Configuración → Ubicación**. Tests: `backend/test/locationPolicy.test.js` |
| LEG-031 | Alta | La app Android no enlazaba privacidad, aviso legal ni eliminación de cuenta. | RGPD 13; política de datos de usuario de Google Play | Enlaces en login, registro (con primera capa informativa) y Perfil → Seguridad, tus datos y privacidad |
| LEG-032 | Media | `/privacidad` incompleta: sin NIF ni domicilio, sin base jurídica y plazo por finalidad, sin destinatarios, sin transferencias (push web), sin obligatoriedad ni origen de los datos. | RGPD 13 | Página reescrita y alimentada por **Configuración → Legal y privacidad** (`GET /api/public/legal`) |
| LEG-033 | Media | No había aviso legal en el portal ni dónde guardar los datos societarios. | LSSI 10 | `/aviso-legal` nuevo; campos `legal.*` en el panel |
| LEG-034 | Media | IP y navegador del registro de auditoría se guardaban indefinidamente. | RGPD 5.1.e | Migración `014_audit_ip_retention.sql` + tarea diaria: se borran a los `AUDIT_IP_RETENTION_MONTHS` (12) conservando el evento |
| LEG-035 | Baja | Texto de la pantalla de permisos de ubicación de la app impreciso. | Play (aviso destacado) | «Solo si tu empresa lo tiene activado…» |

## Configuración nueva

| Variable | Defecto | Uso |
|---|---|---|
| `AUDIT_IP_RETENTION_MONTHS` | 12 | Meses que se guardan IP/navegador de la auditoría |
| `XYON_PROVIDER_NAME` / `_TAX_ID` / `_ADDRESS` / `_EMAIL` | vacío | Xyon como encargado en `/privacidad` y `/aviso-legal` |

Ajustes (`GlobalSettings`): `locationPolicy` (JSON, solo vía `PUT /api/admin/location-policy`, auditado) y
`legal.name`, `legal.taxId`, `legal.address`, `legal.registry`, `legal.phone`, `legal.dpoName`,
`legal.dpoEmail`, `legal.recipients`, `legal.gestoriaName`, `legal.recipientsOther`,
`legal.payrollRetentionYears`, `legal.jurisdiction`, `legal.extraNotice` (públicos).

## Compatibilidad

- Sin configurar, los departamentos que ya tenían ubicación de oficina siguen registrándola en oficina.
- La app 7.9 con un servidor antiguo (sin `location` en `/fichajes/current`) mantiene el comportamiento anterior.

## Widgets de escritorio (app 7.9)

Widgets 2×2 y 4×2 con estado, cronómetro de la jornada en curso, horas de la semana y turno. Se
actualizan al instante al fichar desde la app, al enviar fichajes sin conexión y, con «Avisos al
instante», cuando se ficha desde la web (evento SSE `fichaje`). Guardan solo lo que muestran, en
almacenamiento privado, y se borran al cerrar sesión. Al tocarlos se abre la app (nunca fichan solos).

## Pendiente (no técnico)

1. Rellenar **Configuración → Legal y privacidad** en cada instancia y las variables `XYON_PROVIDER_*`.
2. Firmar el DPA y el anexo de subencargados (incluye push web y monitor) con cada cliente.
3. EIPD (`templates/DPIA-geolocalizacion.md`) en cada cliente que active la ubicación, sobre todo en teletrabajo.
4. Revisión de los textos por abogado/a; pentest externo; `TRUSTED_IP_HEADER` en producción.
5. Actualizar el formulario de Seguridad de los datos de Google Play (`docs/legal/09`).
