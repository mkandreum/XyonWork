# Google Play — Seguridad de los datos (respuestas)

**Basado en el comportamiento real de XyonWorkApp 7.9. Revisar antes de enviar.**

Cambios 7.9: la ubicación solo se pide y se envía si la empresa la activa (general, departamento o
persona; oficina y/o teletrabajo); la app enlaza privacidad, aviso legal y eliminar cuenta desde el
login, el registro y Perfil → Seguridad, tus datos y privacidad; widgets de escritorio que muestran
el estado de fichaje (datos guardados solo en el almacenamiento privado de la app y borrados al
cerrar sesión).

**¿Recoge o comparte datos?** Recoge; **no comparte** con terceros (los envía solo al servidor de
la empresa del usuario, que actúa como responsable).
**¿Cifrado en tránsito?** Sí (solo HTTPS).
**¿Se puede solicitar la eliminación?** Sí: `https://<empresa>/eliminar-cuenta` (y la ficha de la
app enlaza la página genérica de Xyon con el procedimiento).

| Tipo de dato | Recogido | Obligatorio | Finalidad |
|---|---|---|---|
| Nombre, email | Sí | Sí | Funcionalidad de la app, gestión de la cuenta |
| Ubicación precisa | Sí | No (solo si la empresa la activa para esa persona y modalidad; solo en el momento de fichar, nunca en segundo plano) | Funcionalidad (fichaje) |
| Información financiera (nóminas) | Sí | No | Funcionalidad (consulta de nóminas) |
| Información de salud (justificantes) | Sí | No | Funcionalidad (ausencias) |
| Fotos (avatar) | Sí | No | Personalización |
| Archivos y documentos (justificantes, nóminas firmadas) | Sí | No | Funcionalidad |
| Identificadores de dispositivo, analítica, publicidad | **No** | — | — |

**Aviso destacado de ubicación (política de Play):** la pantalla de permisos explica que solo se usa
si la empresa lo tiene activado y en el momento de fichar, y la pantalla de inicio avisa antes de
fichar cuando se va a registrar.

**Permisos:** `ACCESS_FINE/COARSE_LOCATION` (fichaje, solo en primer plano y si la empresa lo activa),
`POST_NOTIFICATIONS` (avisos), `USE_BIOMETRIC` (bloqueo de la app), `SCHEDULE_EXACT_ALARM`
(recordatorio de turno), `RECEIVE_BOOT_COMPLETED` (rehacer recordatorios), escáner de QR de Google
Play services sin permiso de cámara.

**Política de privacidad:** la del empleador (`/privacidad` de cada instancia) + la de Xyon.
