# Documentación legal — borradores

**Estado:** BORRADOR para revisión por abogado/a y DPD. No publicar ni firmar sin esa revisión.
**Fecha:** 2026-10-20 · **Base:** RGPD, LOPDGDD (LO 3/2018), ET art. 34.9 y RDL 8/2019, Ley 10/2021
de trabajo a distancia, LSSI-CE (Ley 34/2002), política de Google Play.

Los textos describen lo que la aplicación hace realmente (ver `docs/compliance/02-data-map-ropa.md`).
Los campos entre `[corchetes]` los rellena Xyon o el cliente.

**En la aplicación (desde 2026-10-27)** el cliente no tiene que editar textos: en **Configuración →
Legal y privacidad** rellena razón social, NIF, domicilio, datos registrales, contacto de privacidad,
DPD, destinatarios (gestoría, TGSS, AEAT, Inspección, RLT, mutua…), años de conservación de nóminas,
juzgados e información adicional. Con eso se generan solas `/privacidad` (art. 13 RGPD completo),
`/aviso-legal` (art. 10 LSSI), `/cookies` y `/eliminar-cuenta`, enlazadas desde el login web y app.
Los datos de Xyon como proveedor se configuran por instancia con `XYON_PROVIDER_NAME`,
`XYON_PROVIDER_TAX_ID`, `XYON_PROVIDER_ADDRESS` y `XYON_PROVIDER_EMAIL`.
Cuándo se registra la ubicación al fichar se decide en **Configuración → Ubicación** (general,
departamento o persona; oficina y teletrabajo) y el aviso de privacidad se adapta a lo elegido.

| Documento | Quién lo usa | Para qué |
|---|---|---|
| `01-contrato-encargado-dpa.md` | Xyon ↔ cliente | Contrato de encargado del tratamiento (art. 28 RGPD) |
| `02-aviso-privacidad-empleados.md` | Cliente → su plantilla | Información art. 13 RGPD (también en la app: `/privacidad`) |
| `03-politica-privacidad-web.md` | Xyon | Web comercial y clientes potenciales (Xyon como responsable) |
| `04-politica-cookies.md` | Xyon / cliente | Cookies y almacenamiento local (también en `/cookies`) |
| `05-aviso-legal-lssi.md` | Xyon | Datos del prestador (art. 10 LSSI) |
| `06-condiciones-servicio-sla.md` | Xyon ↔ cliente | Condiciones, niveles de servicio, salida |
| `07-subencargados.md` | Xyon → clientes | Lista de subencargados (anexo del DPA) |
| `08-informacion-registro-jornada.md` | Cliente → plantilla y representantes | Información y consulta sobre el registro de jornada y la geolocalización |
| `09-google-play-data-safety.md` | Xyon | Respuestas del formulario de seguridad de datos |
