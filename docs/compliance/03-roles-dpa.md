# 03 — Roles, DPA y contratos

**Estado:** borrador · **Revisión legal:** pendiente

## 1. Quién es responsable y quién encargado

### SaaS alojado por Xyon

- **Responsable:** empresa cliente.
- **Encargado:** Xyon Platforms.
- **Subencargados:** hosting, backups, SMTP, push, monitorización, soporte.

El cliente decide para qué se tratan los datos (gestión de empleados, nóminas, fichajes) y
Xyon solo los trata siguiendo sus instrucciones documentadas.

### Self-hosted en infraestructura del cliente

- **Responsable y encargado:** el cliente.
- Xyon no accede a datos salvo soporte.
- Si Xyon accede, se convierte en encargado para ese acceso y necesita instrucciones,
  confidencialidad, registro y medidas de seguridad.

### Casos que convierten a Xyon en responsable

- Usar datos de clientes para marketing, benchmarking o entrenamiento de modelos.
- Enviar comunicaciones comerciales propias a empleados del cliente.
- Analítica propia no agregada/anonimizada.
- Decidir fines o medios del tratamiento más allá de las instrucciones del cliente.

**Regla:** Xyon no usará datos del cliente para fines propios sin contrato, base jurídica e
información separada.

## 2. Contenido obligatorio del DPA (art. 28 RGPD)

| Cláusula | Contenido |
|---|---|
| Objeto | Servicios de plataforma de empleados, fichajes, nóminas y documentos |
| Duración | Vigencia del contrato + periodo de devolución/supresión |
| Naturaleza y finalidad | Alojamiento, operación, soporte, backups, seguridad |
| Tipos de datos | Identificativos, laborales, fichajes, nóminas, salud, geolocalización |
| Interesados | Empleados, managers, administradores, contactos |
| Instrucciones | Solo las documentadas; el cliente puede actualizarlas por escrito |
| Confidencialidad | Personal autorizado con NDA |
| Seguridad | Medidas del art. 32 y anexo técnico |
| Subencargados | Autorización general + lista + derecho de objeción + flujo de alta |
| Derechos | Asistencia al cliente |
| Brechas | Notificación sin dilación indebida y apoyo |
| DPIA | Asistencia |
| Devolución/supresión | Al finalizar, salvo retención legal |
| Auditoría | Derecho de auditoría razonable, informes, cuestionarios |
| Transferencias | SCC/TIA o ubicación UE |
| Responsabilidad | Límites, indemnidad, seguro |
| Orden de prevalencia | DPA prevalece sobre contrato en materia de datos |

## 3. Obligaciones del cliente (responsable)

- Tener base jurídica para tratar datos de empleados.
- Informar a los empleados y, si procede, consultar a representantes.
- Realizar DPIA cuando sea necesario (geolocalización, salud, monitorización).
- Configurar la plataforma de forma proporcionada (GPS, retención, accesos).
- No introducir datos excesivos ni categorías especiales innecesarias.
- Atender derechos de los interesados; Xyon asiste.
- Mantener actualizados los datos.
- Designar DPO si es obligatorio.
- Firmar el DPA y la lista de subencargados.
- No usar la plataforma para vigilancia ilícita.

## 4. Obligaciones de Xyon (encargado)

- Tratar solo según instrucciones.
- Confidencialidad del personal.
- Medidas de seguridad apropiadas.
- No subcontractar sin autorización.
- Asistir en derechos, DPIA y brechas.
- Notificar brechas sin dilación indebida.
- Devolver o suprimir datos al finalizar.
- Permitir auditorías razonables.
- Mantener registro de actividades como encargado.
- Notificar cambios de subencargados.
- Mantener un contacto de seguridad y privacidad.

## 5. Subencargados

### Autorización

- **General:** el cliente autoriza categorías de subencargados necesarios para el servicio.
- **Específica:** para categorías no listadas o datos sensibles.
- Xyon debe informar de altas/cambios con antelación y permitir objeción.

### Lista mínima

| Categoría | Proveedor | País | Datos | DPA/SCC | Estado |
|---|---|---|---|---|---|
| Hosting/VPS | Por definir | UE preferible | Todos | Pendiente | `Pendiente` |
| Backups | Por definir (S3/B2/MinIO) | UE preferible | BD + archivos | Pendiente | `Pendiente` |
| SMTP | Por definir | UE preferible | Emails, nombres | Pendiente | `Pendiente` |
| Push | Navegador/FCM si se añade | Según proveedor | Endpoint | Pendiente | `Pendiente` |
| Monitorización | Por definir | UE | Logs/metadatos | Pendiente | `Pendiente` |
| Pagos | Por definir | UE | Datos de facturación | Pendiente | `Pendiente` |
| Google Fonts | Google | EE. UU. | IP | Evitar/self-host | `Riesgo` |
| ui-avatars.com | Tercero | EE. UU. probable | Nombre | Evitar/generar local | `Riesgo` |
| Google Play | Google | EE. UU. | Datos de cuenta/desarrollador | Google DPA | `Pendiente` |

Ver [`08-vendors-subprocessors.md`](08-vendors-subprocessors.md).

## 6. Acceso de soporte

Reglas mínimas:

1. Ticket o autorización escrita del cliente.
2. Acceso nominal, no compartido.
3. MFA obligatorio.
4. Duración limitada; revocación al cerrar.
5. Registro de qué se accedió y para qué.
6. No descargar datos a equipos locales salvo necesidad justificada.
7. Cifrado del dispositivo y del canal.
8. NDA y formación.
9. Prohibido usar datos reales en desarrollo/pruebas.
10. Revisión periódica de accesos.

## 7. Transferencias internacionales

- Preferir hosting, backups y SMTP en la UE.
- Si hay transferencia: SCC 2021/914, evaluación de impacto de la transferencia (TIA) y
  medidas suplementarias.
- Documentar país, proveedor, datos, mecanismo y fecha de revisión.
- Para EE. UU., comprobar si el proveedor está certificado en el EU-US Data Privacy
  Framework; no basta por sí solo, hay que evaluar.
- Google Fonts y ui-avatars: evitar la transferencia self-hosteando o generando local.

## 8. Auditoría y evidencias

El cliente puede pedir:

- DPA firmado;
- lista de subencargados;
- medidas de seguridad;
- resultado de pentest/resumen;
- certificaciones (ISO 27001/SOC 2) si existen;
- plan de continuidad y backups;
- política de incidentes;
- cuestionario de seguridad (CAIQ/SIG);
- pruebas de restauración;
- información de ubicación de datos.

Xyon debe mantener un **trust center** mínimo con estos documentos.

## 9. Responsabilidad, seguro y salida

- Limitar responsabilidad por daños indirectos, salvo dolo/negligencia grave o lo que
  imponga la ley.
- Contratar seguro de responsabilidad civil/ciber.
- Definir indemnidad por usos ilícitos del cliente.
- Definir proceso de salida: export completo, plazo, formato, borrado certificado.
- Definir qué pasa con backups al terminar (retención, borrado, certificado).
- Definir soporte y niveles de servicio.

## 10. Checklist antes de firmar con un cliente

- [ ] DPA revisado por abogado/a.
- [ ] Anexo de medidas de seguridad.
- [ ] Lista de subencargados actualizada.
- [ ] Ubicación de datos y transferencias.
- [ ] DPIA del cliente o plantilla.
- [ ] Aviso de privacidad para empleados.
- [ ] Procedimiento de derechos.
- [ ] Procedimiento de brechas.
- [ ] Backup/restore documentado.
- [ ] Seguro y límites de responsabilidad.
- [ ] SLA y soporte.
- [ ] Confidencialidad del personal.
- [ ] Plan de salida y borrado.
