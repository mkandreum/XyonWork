# Subencargados del tratamiento (Anexo II del DPA)

**BORRADOR — completar con los proveedores reales antes de firmar**

| Proveedor | Servicio | Datos | Ubicación | Garantías |
|---|---|---|---|---|
| [Hosting, p. ej. Hetzner Online GmbH] | Servidores y almacenamiento | Todos los de la instancia | Alemania/Finlandia (UE) | DPA del proveedor |
| [Almacenamiento de copias, p. ej. Backblaze EU] | Copias cifradas fuera del servidor | Copias cifradas (sin acceso al contenido) | UE | DPA |
| [Email transaccional, p. ej. servidor SMTP del cliente o proveedor UE] | Envío de avisos y recuperación de contraseña | Email, nombre, contenido del aviso | UE | DPA |
| [Monitorización, p. ej. healthchecks.io] | Aviso de copias fallidas | Ninguno personal (solo señales) | UE | — |

| [Monitor de errores central (XyonWorkMonitor), si se activa] | Errores de la aplicación | Mensajes de error con emails y tokens sustituidos | [UE] | DPA |

**Servicios de notificaciones push del navegador** (Google FCM para Chrome/Edge en Android, Mozilla
autopush, Apple Push, Microsoft WNS): solo si la persona activa las notificaciones en la web. El
contenido va cifrado de extremo a extremo (Web Push, RFC 8291); el servicio solo ve metadatos de
entrega. Pueden estar fuera del EEE: amparo en el Marco de Privacidad de Datos UE-EE. UU. o
cláusulas contractuales tipo. Se informa en `/privacidad` (apartado de transferencias).

Fuera de esto no hay subencargados fuera del EEE. Google Play distribuye la app Android pero no trata
datos de la instancia. Las notificaciones de la app Android no usan Firebase.
