# 11 — Checklist de comercialización

**Estado:** borrador · **Objetivo:** vender a pymes sin bloquear el crecimiento

## 1. Fundación legal y societaria

- [ ] Sociedad constituida y datos registrales.
- [ ] NIF, domicilio, email y teléfono públicos (LSSI).
- [ ] Marca/dominio `xyonwork.com` registrado.
- [ ] Licencia de software y titularidad definidas.
- [ ] Seguro de responsabilidad civil/ciber.
- [ ] Abogado/a de protección de datos y laboral.
- [ ] DPO evaluado/designado.
- [ ] Contrato marco de servicios.
- [ ] DPA y anexo de seguridad.
- [ ] Términos, privacidad, cookies y aviso legal.
- [ ] Política de retención y borrado.
- [ ] Procedimiento de derechos.
- [ ] Plan de incidentes.
- [ ] Lista de subencargados.
- [ ] Acuerdos de confidencialidad.

## 2. Privacidad y datos

- [ ] RoPA de Xyon y plantilla para clientes.
- [ ] DPIA de geolocalización.
- [ ] DPIA de datos de salud.
- [ ] Minimización de datos.
- [ ] Base jurídica por finalidad.
- [ ] Retención y bloqueo.
- [ ] Export/borrado/anonimización.
- [ ] Registro de solicitudes de derechos.
- [ ] Transferencias internacionales revisadas.
- [ ] Google Fonts/ui-avatars eliminados.
- [ ] Aviso para empleados del cliente.
- [ ] Información/consulta a representantes.
- [ ] Convenio/teletrabajo evaluado.
- [ ] Data Safety de Google Play.
- [ ] Política de privacidad de la app.

## 3. Registro de jornada

- [ ] Registro diario inicio/fin.
- [ ] Pausas y jornada efectiva.
- [ ] Horas extras/complementarias.
- [ ] Jornada parcial.
- [ ] Teletrabajo.
- [ ] Zona horaria/DST.
- [ ] Correcciones trazables.
- [ ] Registro inmutable/hash.
- [ ] Cierre mensual y acuse.
- [ ] Acceso del trabajador.
- [ ] Acceso de representantes.
- [ ] Export para inspección.
- [ ] Conservación 4 años.
- [ ] Bloqueo tras baja.
- [ ] Auditoría de accesos.
- [ ] Backup/restore.

## 4. Seguridad mínima

- [ ] MFA admin y soporte.
- [ ] Revocación de sesiones.
- [ ] Cookies `HttpOnly`/`SameSite` o equivalente.
- [ ] Auditoría append-only.
- [ ] Backups cifrados locales + offsite.
- [ ] Restore probado.
- [ ] Monitorización y alertas.
- [ ] Antivirus en subidas.
- [ ] CSP sin `unsafe-inline` (o justificación).
- [ ] Rate limit por cuenta.
- [ ] Verificación de email.
- [ ] Escaneo de dependencias/imágenes.
- [ ] SAST/DAST.
- [ ] Pentest externo.
- [ ] Gestión de secretos/rotación.
- [ ] Revisión de accesos.
- [ ] Formación.
- [ ] Gestión de cambios.
- [ ] Plan de continuidad/DR.
- [ ] Runbook de incidentes.
- [ ] Contacto de seguridad.
- [ ] DMARC/SPF/DKIM.
- [ ] WAF/DDoS.
- [ ] Logs centralizados/retención.
- [ ] DLP/control de exportaciones.
- [ ] Play Integrity.
- [ ] Política de actualizaciones Android.

## 5. Producto y operaciones

- [ ] Alta de empresa automatizada (Coolify API).
- [ ] Subdominio + TLS wildcard/certificado.
- [ ] Dominio propio.
- [ ] Onboarding Android (código/URL/QR).
- [ ] Validación de host y confirmación.
- [ ] Cambio de empresa y limpieza de sesión.
- [ ] Branding por empresa.
- [ ] Invitaciones y CSV.
- [ ] Roles y permisos revisados.
- [ ] Panel de estado/versión.
- [ ] Backups por cliente.
- [ ] Export por cliente.
- [ ] Baja/borrado por cliente.
- [ ] Soporte y SLA.
- [ ] Facturación.
- [ ] Monitorización por cliente.
- [ ] Documentación de onboarding.
- [ ] Documentación de restore.

## 6. Ventas y confianza

- [ ] Web comercial.
- [ ] Pricing y planes.
- [ ] Casos de uso.
- [ ] Demo.
- [ ] Trust center.
- [ ] Cuestionario de seguridad preparado.
- [ ] DPA descargable.
- [ ] Lista de subencargados.
- [ ] Resumen de pentest.
- [ ] Certificaciones (si existen).
- [ ] Referencias/pilotos.
- [ ] Contrato y anexos.
- [ ] Proceso de alta y baja.
- [ ] Canal de soporte.
- [ ] Política de SLA.

## 7. Enterprise (no antes de P0/P1)

- [ ] SSO/SAML.
- [ ] SCIM.
- [ ] MFA obligatorio.
- [ ] RBAC avanzado.
- [ ] Auditoría exportable.
- [ ] Retención configurable.
- [ ] Data residency.
- [ ] DPA/SCC.
- [ ] ISO 27001 o SOC 2.
- [ ] Pentest anual.
- [ ] Seguro.
- [ ] Continuidad/DR con RTO/RPO.
- [ ] Notificación de incidentes.
- [ ] Auditoría de proveedores.
- [ ] Plan de salida.
- [ ] Accesibilidad WCAG.
- [ ] ENS si sector público.

## 8. Criterios de "go"

Se puede vender a pymes cuando:

- [ ] P0 legal cerrado.
- [ ] P0 seguridad cerrado.
- [ ] Backups cifrados y restore probado.
- [ ] Registro de jornada conforme.
- [ ] DPA/avisos/términos publicados.
- [ ] Proveedores con DPA.
- [ ] Incidentes documentado.
- [ ] Derechos implementados.

No vender a enterprise hasta cerrar P1 y tener pentest/certificación.

## 9. Riesgos comerciales

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Cliente pide DPA y no hay | Pérdida de venta | DPA listo |
| Cliente pide ISO 27001 | Bloqueo enterprise | Roadmap/certificación |
| Brecha de datos | Reputación/legal | MFA, backups, incidentes |
| Pérdida de datos | Fin del negocio | Backups/restore |
| Sanción laboral | Cliente enfadado | Registro de jornada |
| Geolocalización excesiva | Reclamación | DPIA/opcional |
| Dependencia de un hosting | Caída | Multi-proveedor/DR |
| Coste de N instancias | Márgenes | Automatización/medición |
| Suplantación de subdominio | Phishing | Validación/TLS/DMARC |
| QR malicioso | Robo de credenciales | Confirmar host |
