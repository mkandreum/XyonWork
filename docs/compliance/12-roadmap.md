# 12 — Roadmap de cumplimiento y seguridad

**Estado:** borrador · **Horizonte:** 0–12 meses

> Las duraciones son orientativas y dependen de dedicación, revisión legal y alcance.
> No empezar a vender a enterprise antes de cerrar P0/P1.

## Fase 0 — Fundación legal (2–4 semanas)

**Objetivo:** poder firmar con un cliente sin incumplir lo básico.

| Tarea | Responsable | Entregable |
|---|---|---|
| Constituir/identificar sociedad y datos LSSI | Dirección | Datos públicos |
| DPA + anexo de seguridad | Abogado/a + Xyon | Contrato |
| Aviso legal, privacidad, cookies, términos | Abogado/a | Textos publicados |
| RoPA y retención | DPO/abogado/a | Documento |
| DPIA geolocalización y salud | DPO + técnico | DPIA aprobada |
| Lista de subencargados | Xyon | Trust center |
| Procedimiento de derechos | Xyon | Runbook |
| Plan de incidentes | Xyon | Runbook |
| Aviso para empleados | Cliente/Xyon | Plantilla |
| Google Fonts/ui-avatars | Técnico | Eliminados |

**Salida:** P0 legal cerrado.

## Fase 1 — Seguridad y jornada (3–5 semanas)

**Objetivo:** datos sensibles protegidos y registro de jornada defendible.

| Tarea | Responsable | Entregable |
|---|---|---|
| MFA admin/soporte | Backend/Android | TOTP/WebAuthn |
| Revocación de sesión/dispositivos | Backend | Lista + revoke |
| Cookies seguras o equivalente | Frontend/backend | Token no accesible a JS |
| `AuditLog` append-only | Backend | Tabla + consulta + retención |
| Registro de jornada inmutable | Backend | `TimeEvent` + hash |
| Acceso trabajador/representantes | Frontend/backend | Vistas + export |
| Correcciones y cierre mensual | Backend | Flujo + acuse |
| Conservación 4 años/bloqueo | Backend | Job + política |
| Export/borrado/anonimización | Backend | Endpoints + auditoría |
| Antivirus subidas | Infra | ClamAV/escaneo |
| Rate limit por cuenta | Backend | Backoff/bloqueo |
| Verificación email | Backend | Token |
| CSP/nonces | Frontend | Sin `unsafe-inline` |
| CI seguridad | DevOps | npm audit, Trivy, SAST |
| Pentest | Externo | Informe + fixes |

**Salida:** P0/P1 técnicos cerrados.

## Fase 2 — Continuidad (2–3 semanas)

| Tarea | Responsable | Entregable |
|---|---|---|
| RPO/RTO por plan | Dirección | Documento |
| Backup BD `pg_dump`/`pgBackRest` | DevOps | Job |
| Backup `uploads` con restic | DevOps | Job |
| Cifrado + offsite + object lock | DevOps | Repos |
| Claves por cliente/escrow | Dirección/DevOps | Procedimiento |
| Monitorización/alertas | DevOps | Dashboard |
| Restore probado | DevOps | Informe |
| Runbook DR | DevOps | Documento |
| Backup de secretos | DevOps | Bundle cifrado |
| Export ZIP admin | Backend | ZIP cifrado + auditoría |

**Salida:** continuidad demostrable.

## Fase 3 — Comercialización (2–4 semanas)

| Tarea | Responsable | Entregable |
|---|---|---|
| Alta automática Coolify | DevOps | Script/API |
| Subdominios/TLS wildcard | DevOps | DNS/certificados |
| Onboarding Android | Android | Código/URL/QR |
| Dominio propio | DevOps | CNAME + cert |
| Trust center | Dirección | Web |
| Cuestionario seguridad | Xyon | Respuestas |
| Data Safety Play | Android | Publicado |
| SLA/soporte | Dirección | Documento |
| Facturación | Dirección | Stripe/facturas |
| Onboarding cliente | Soporte | Guía |
| Baja/export | Xyon | Procedimiento |

**Salida:** primer cliente pyme sin bloqueantes.

## Fase 4 — Escala (3–6 meses)

| Tarea | Responsable | Entregable |
|---|---|---|
| SSO/SAML/SCIM | Backend | Enterprise |
| Auditoría avanzada/export | Backend | Consola |
| DLP/control export | Backend | Reglas |
| ISO 27001/SOC 2 | Consultor | Certificación |
| Pentest anual | Externo | Informe |
| DR multi-región | DevOps | Réplica |
| Multi-tenant pooled (evaluar) | Arquitectura | Decisión |
| Accesibilidad WCAG | Frontend | Auditoría |
| AI Act/CRA/NIS2 | Legal | Evaluación |

## Dependencias

- Fase 0 antes de firmar.
- DPIA antes de activar GPS/salud.
- Backup antes de datos reales.
- MFA antes de admin de producción.
- Pentest antes de enterprise.
- DPA antes de onboarding.

## Métricas de progreso

- % de P0 cerrados.
- % de P1 cerrados.
- Backups verificados/mes.
- Restores exitosos/trimestre.
- Tiempo medio de parcheo.
- Nº de clientes con DPA.
- Nº de incidentes/brechas.
- Cobertura de auditoría.
- Nº de admins con MFA.

## Riesgos del roadmap

| Riesgo | Mitigación |
|---|---|
| La revisión legal se retrasa | Empezar por plantillas y abogado/a externo |
| El refactor de jornada es grande | Diseñar `TimeEvent` antes de tocar UI |
| N instancias multiplica ops | Automatizar Coolify y backups |
| Coste de certificaciones | Posponer hasta tener ingresos |
| Falta de tiempo | Priorizar P0 y vender solo pymes |
