# 00 — Resumen ejecutivo

**Fecha:** 2026-10-19 · **Base:** revisión documental y de código de alto nivel
**Alcance:** XyonEmpleados (web/backend) + XyonEmpleadosApp (Android) + despliegue Coolify

## Veredicto

El producto es técnicamente viable y ya tiene controles de seguridad por encima de la
media para un proyecto pequeño. Pero **todavía no está listo para comercializarse con
datos de nóminas y fichajes** sin cerrar los bloqueantes legales y de continuidad.

No es un "no"; es un "todavía no, y este es el orden".

## Bloqueantes antes de vender (P0)

| # | Bloqueante | Por qué |
|---|---|---|
| 1 | No hay DPA, avisos de privacidad, términos ni política de cookies | Sin contrato de encargado no se puede tratar datos de empleados de un cliente |
| 2 | No hay registro de actividades de tratamiento (RoPA) | Obligación del art. 30 GDPR/LOPDGDD |
| 3 | No hay DPIA para geolocalización y datos de salud | Fichajes con GPS y justificantes médicos son tratamientos de alto riesgo |
| 4 | Registro de jornada incompleto | RD 8/2019 y art. 34.9 ET: acceso del trabajador, representantes e inspección, conservación 4 años, trazabilidad |
| 5 | Auditoría en `GlobalSettings`, mutable y sin retención | No sirve como registro fiable de accesos y correcciones |
| 6 | Backups sin cifrado/offsite ni restauración probada | Un fallo o ransomware puede destruir nóminas y fichajes |
| 7 | Sin MFA para administradores y sin revocación de sesión | Un admin comprometido accede a todo |
| 8 | JWT web en `localStorage` | Robo de sesión si hay XSS |
| 9 | Sin proceso de brechas ni respuesta a incidentes | GDPR exige notificar en 72 h y documentar |
| 10 | Sin DPA/SCC con proveedores (hosting, SMTP, push, backups, fuentes/avatares) | Transferencias y encargados sin regular |
| 11 | Sin herramientas de derechos: exportar, borrar, anonimizar | Arts. 15–17 y 20 GDPR |
| 12 | Datos médicos y geolocalización sin minimización ni restricción específica | Riesgo alto y posible vigilancia desproporcionada |

## Fortalezas actuales

- HTTPS obligatorio, HSTS, CSP, `nosniff`, `frameAncestors: none`, CORS cerrado.
- Rate limiting por IP real y límites específicos para login/reset.
- JWT HS256 con rol y departamento releídos de la BD en cada petición.
- Comprobaciones de propiedad en nóminas/justificantes y protección contra IDOR.
- Subidas con validación de tipo, `nosniff` y nombres por usuario.
- Contraseñas con bcrypt 12; contraseñas aleatorias en importaciones.
- Servicio de auditoría para acciones sensibles (aunque su almacenamiento debe cambiar).
- Docker no-root, `cap_drop`, `no-new-privileges`, secretos por entorno.
- Android con token cifrado en Keystore, sin logs de credenciales, HTTPS only.
- Migraciones automáticas con backup previo.
- No se han encontrado inyecciones SQL, `eval` ni ejecución de comandos.

## Decisiones de producto que condicionan el cumplimiento

- Una instancia por cliente: simplifica el aislamiento, pero multiplica backups,
  actualizaciones, certificados y obligaciones operativas.
- El dominio es el identificador de empresa: hay que gobernar subdominios reservados,
  TLS, suplantación y soporte multi-dominio.
- El export ZIP es portabilidad, no backup principal.
- La app Android necesitará URL de servidor en tiempo de ejecución; eso afecta a
  seguridad, soporte y experiencia.

## Plan recomendado

### Fase 0 — Fundación legal (2–4 semanas)
- Constituir/identificar la sociedad y datos LSSI.
- DPA, aviso de privacidad, términos, cookie policy y lista de subencargados.
- RoPA y política de retención.
- DPIA de geolocalización y justificantes médicos.
- Revisión por abogado/a y DPO.

### Fase 1 — Seguridad y registro de jornada (3–5 semanas)
- Tabla `AuditLog` append-only, con retención y consulta.
- MFA para admins, revocación de sesiones y gestión de dispositivos.
- Sustituir JWT en `localStorage` por cookie `HttpOnly`/`SameSite` o patrón equivalente.
- Completar registro de jornada: acceso trabajador, representantes, inspección,
  correcciones trazables, conservación 4 años, export legal.
- Derechos: exportar, borrar/anonimizar, rectificar.
- Minimizar geolocalización y datos médicos; restringir acceso.

### Fase 2 — Continuidad (2–3 semanas)
- Backups cifrados de BD + `uploads`, locales y offsite.
- Restauración probada y documentada.
- Monitorización y alertas.
- Runbook de incidentes y simulacro.

### Fase 3 — Comercialización (2–4 semanas)
- Contratos, SLA, soporte, facturación, alta de clientes.
- Trust center mínimo: DPA, subencargados, medidas de seguridad, contacto.
- Google Play Data Safety y política de privacidad de la app.
- Checklist enterprise.

### Fase 4 — Escala y certificaciones (3–12 meses)
- ISO 27001 / SOC 2 si se vende a enterprise.
- Pentest anual.
- SSO/SAML, SCIM, auditoría avanzada, DLP.
- Evaluar multitenencia pooled si el coste operativo lo exige.

## Criterio de "listo para vender" (MVP)

Se puede empezar a vender a pymes cuando:

- [ ] DPA + aviso de privacidad + términos revisados por abogado/a.
- [ ] RoPA y política de retención aprobadas.
- [ ] DPIA de geolocalización y salud aprobada.
- [ ] Registro de jornada con acceso y conservación legal.
- [ ] Backup cifrado offsite + restauración probada.
- [ ] MFA admin y revocación de sesión.
- [ ] Proceso de brechas documentado.
- [ ] Subencargados con DPA/SCC.
- [ ] Export/borrado de datos por cliente.
- [ ] Google Play Data Safety y política de privacidad publicadas.

## Limitaciones de este análisis

- No se ha hecho pentest, revisión de infraestructura real, DNS/TLS, Coolify, backups
  ni configuración del host.
- No se ha revisado el cumplimiento del convenio colectivo de cada cliente.
- No se ha validado la licencia de todas las dependencias.
- No se ha revisado accesibilidad, rendimiento ni seguridad de la cadena de suministro
  más allá de `npm audit` reportado en `SECURITY_AUDIT.md`.
- No es asesoramiento jurídico.
