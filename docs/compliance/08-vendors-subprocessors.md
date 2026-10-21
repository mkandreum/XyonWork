# 08 — Proveedores y subencargados

**Estado:** borrador · **Revisión legal:** pendiente

## 1. Regla

Todo proveedor que trate datos personales por cuenta de Xyon o del cliente debe tener:

- contrato/DPA;
- finalidad y datos limitados;
- medidas de seguridad;
- ubicación y transferencias;
- subencargados autorizados;
- notificación de brechas;
- retención y borrado;
- derecho de auditoría;
- plan de salida.

## 2. Inventario inicial

| Categoría | Proveedor | País/región | Datos | Uso | DPA/SCC | Riesgo |
|---|---|---|---|---|---|---|
| Hosting/VPS | Por definir | UE preferible | Todos | Ejecutar Coolify/app/BD | Pendiente | Alto |
| Backups | Por definir (S3/B2/MinIO) | UE preferible | BD + archivos cifrados | Offsite | Pendiente | Alto |
| SMTP | Por definir | UE preferible | Email, nombre, enlaces | Notificaciones/reset | Pendiente | Medio |
| Push web | Navegador del usuario | Según usuario | Endpoint, claves | Notificaciones | Pendiente | Medio |
| Push Android | FCM si se añade | Google | Token, datos de notificación | Notificaciones | Pendiente | Medio |
| DNS/TLS | Cloudflare/otro | Global | IP, metadatos | Dominios/certificados | Pendiente | Medio |
| Monitorización | Por definir | UE | Logs, métricas | Disponibilidad | Pendiente | Medio |
| Pagos | Por definir | UE | Datos de facturación | Cobros | Pendiente | Alto |
| Email marketing | Por definir | UE | Contactos | Comunicaciones | Pendiente | Medio |
| Google Fonts | Google | EE. UU. | IP | Tipografía | Evitar/self-host | **Alto** |
| ui-avatars.com | Tercero | EE. UU. probable | Nombre, IP | Avatar por defecto | Evitar/generar local | **Alto** |
| Google Play | Google | EE. UU. | Cuenta de desarrollador, datos de app | Distribución | Google DPA | Medio |
| Herramientas IA de desarrollo | Varios | Varios | Código, no datos reales | Desarrollo | Prohibido con datos reales | Medio |

## 3. Riesgos detectados en el código

### Google Fonts

`index.html` carga:

```
https://fonts.googleapis.com
https://fonts.gstatic.com
```

La IP del empleado se envía a Google. En la UE se ha cuestionado la base jurídica de esta
transferencia. **Recomendación:** self-host de las fuentes (`@fontsource` o archivos
locales) y eliminar `preconnect`.

### ui-avatars.com

El backend crea avatares por defecto con:

```
https://ui-avatars.com/api/?name=<nombre>
```

El nombre del empleado se envía a un tercero. **Recomendación:** generar avatares locales
(iniciales + color) o usar un servicio propio. Migrar los avatares existentes.

### SMTP

El cliente configura su propio SMTP; en SaaS Xyon puede ofrecer uno. Si Xyon lo gestiona,
es subencargado. Verificar TLS, DPA y región. La contraseña se cifra con
`ENCRYPTION_KEY`.

### Push

Web Push usa el servicio del navegador; FCM si se añade Android. Declarar en privacidad y
Data Safety.

### Backups

Elegir proveedor UE, cifrado cliente-side, object lock y DPA. No usar el mismo proveedor
que el hosting si se puede evitar.

## 4. Clasificación de proveedores

| Nivel | Criterio | Debida diligencia |
|---|---|---|
| Crítico | Acceso a datos sensibles o infraestructura | DPA, SCC, auditoría, continuidad, seguro |
| Alto | Procesa datos personales | DPA, cuestionario, ubicación |
| Medio | Metadatos/logs | DPA, revisión anual |
| Bajo | Sin datos personales | Revisión básica |

## 5. Contenido del DPA con proveedor

- objeto y duración;
- instrucciones;
- confidencialidad;
- seguridad;
- subencargados;
- derechos;
- brechas;
- auditoría;
- transferencias;
- devolución/borrado;
- responsabilidad;
- seguro.

## 6. Transferencias internacionales

- Preferir UE/EEE.
- Si hay transferencia: SCC 2021/914 + TIA.
- Documentar:
  - proveedor;
  - país;
  - datos;
  - finalidad;
  - mecanismo;
  - medidas suplementarias;
  - fecha de revisión.
- Revisar el EU-US Data Privacy Framework si aplica, sin asumir que basta.

## 7. Registro de proveedores

Ver [`templates/registro-proveedores.csv`](templates/registro-proveedores.csv).

Columnas:

- proveedor;
- servicio;
- categoría;
- datos;
- interesados;
- país;
- transferencia;
- DPA;
- SCC/TIA;
- certificaciones;
- contacto de seguridad;
- fecha de alta;
- próxima revisión;
- riesgo;
- plan de salida.

## 8. Recomendaciones inmediatas

1. Self-host de Google Fonts.
2. Sustituir ui-avatars.com.
3. Elegir hosting/backups UE con DPA.
4. Firmar DPA con SMTP y backups.
5. Publicar lista de subencargados.
6. Prohibir datos reales en herramientas de IA/desarrollo.
7. Revisar licencias OSS.
8. Añadir cláusula de notificación de brechas.
9. Revisar proveedores anualmente.
10. Documentar la cadena de suministro para clientes enterprise.

## 9. Checklist

- [ ] Inventario completo.
- [ ] DPA de cada proveedor.
- [ ] SCC/TIA si aplica.
- [ ] Lista pública de subencargados.
- [ ] Contacto de seguridad.
- [ ] Notificación de brechas.
- [ ] Retención/borrado.
- [ ] Auditoría.
- [ ] Plan de salida.
- [ ] Revisión anual.
- [ ] Google Fonts/ui-avatars eliminados.

## Matices añadidos en la revisión del 2026-10-21

- **Notificaciones push web:** los avisos viajan por el servicio push del navegador de cada persona
  (Google FCM, Mozilla, Apple). El contenido va cifrado de extremo a extremo (VAPID/Web Push), pero esos
  proveedores reciben metadatos (endpoint, IP del servidor, momento). Declararlo como subencargado /
  transferencia internacional (marco de privacidad UE-EEUU) o desactivar `push` si el cliente no lo acepta.
- **Monitor de errores central (`xyon-monitor`):** recibe mensajes de error con un identificador de usuario
  opaco; los emails y tokens se sustituyen antes de enviarlos. Incluirlo en el anexo de subencargados.
- **SMTP:** lo elige el cliente; es su subencargado.
