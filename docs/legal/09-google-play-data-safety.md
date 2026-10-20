# Google Play — Seguridad de los datos (respuestas)

**Basado en el comportamiento real de XyonEmpleadosApp 7.1. Revisar antes de enviar.**

**¿Recoge o comparte datos?** Recoge; **no comparte** con terceros (los envía solo al servidor de
la empresa del usuario, que actúa como responsable).
**¿Cifrado en tránsito?** Sí (solo HTTPS).
**¿Se puede solicitar la eliminación?** Sí: `https://<empresa>/eliminar-cuenta` (y la ficha de la
app enlaza la página genérica de Xyon con el procedimiento).

| Tipo de dato | Recogido | Obligatorio | Finalidad |
|---|---|---|---|
| Nombre, email | Sí | Sí | Funcionalidad de la app, gestión de la cuenta |
| Ubicación precisa | Sí | No (solo si la empresa la exige al fichar en oficina; nunca en teletrabajo) | Funcionalidad (fichaje) |
| Información financiera (nóminas) | Sí | No | Funcionalidad (consulta de nóminas) |
| Información de salud (justificantes) | Sí | No | Funcionalidad (ausencias) |
| Fotos (avatar) | Sí | No | Personalización |
| Archivos y documentos (justificantes, nóminas firmadas) | Sí | No | Funcionalidad |
| Identificadores de dispositivo, analítica, publicidad | **No** | — | — |

**Permisos:** `ACCESS_FINE/COARSE_LOCATION` (fichaje en oficina, solo en primer plano),
`POST_NOTIFICATIONS` (avisos), `USE_BIOMETRIC` (bloqueo de la app), `SCHEDULE_EXACT_ALARM`
(recordatorio de turno), `RECEIVE_BOOT_COMPLETED` (rehacer recordatorios), escáner de QR de Google
Play services sin permiso de cámara.

**Política de privacidad:** la del empleador (`/privacidad` de cada instancia) + la de Xyon.
