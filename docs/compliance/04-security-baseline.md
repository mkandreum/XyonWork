# 04 — Línea base de seguridad

**Estado:** borrador · **Base:** RGPD art. 32, ISO/IEC 27001 Anexo A, OWASP ASVS 4.0.3
nivel 2, OWASP MASVS, CIS Controls v8

> No se ha realizado penetración ni auditoría de infraestructura. Los estados
> `Cumple (código)` se basan en el repositorio, no en el sistema desplegado.

## 1. Principios

- Seguridad por diseño y por defecto.
- Mínimo privilegio.
- Defensa en profundidad.
- Trazabilidad de accesos y cambios.
- Cifrado en tránsito y en reposo.
- Recuperación probada.
- Cadena de suministro verificada.
- Privacidad desde el diseño.

## 2. Controles y estado

### 2.1 Gobernanza

| ID | Control | Estado | Evidencia / gap |
|---|---|---|---|
| GOV-01 | Política de seguridad aprobada | `No cumple` | No existe documento |
| GOV-02 | Roles y responsabilidades | `Parcial` | No asignados formalmente |
| GOV-03 | Inventario de activos | `No cumple` | No hay inventario |
| GOV-04 | Registro de riesgos | `No cumple` | No existe |
| GOV-05 | Formación y concienciación | `No cumple` | No hay plan |
| GOV-06 | Revisión por la dirección | `No cumple` | No hay ciclo |
| GOV-07 | Cumplimiento legal | `Parcial` | Este pack inicia el trabajo |

### 2.2 Identidad y acceso

| ID | Control | Estado | Evidencia / gap |
|---|---|---|---|
| IAM-01 | Cuentas únicas y nominales | `Cumple (código)` | `User` con email único |
| IAM-02 | Contraseñas robustas | `Parcial` | bcrypt 12; política mínima 8/12 según endpoint |
| IAM-03 | MFA para administradores | `No cumple` | No implementado |
| IAM-04 | MFA para soporte | `No cumple` | No implementado |
| IAM-05 | Gestión de sesiones | `Parcial` | JWT 24 h; sin refresh/revocación |
| IAM-06 | Cierre de sesión remoto | `No cumple` | No hay lista de dispositivos |
| IAM-07 | Revisión de accesos | `No cumple` | No hay proceso |
| IAM-08 | Baja inmediata | `Parcial` | `active=false` invalida tokens en la siguiente petición |
| IAM-09 | Roles y mínimo privilegio | `Parcial` | `EMPLOYEE/MANAGER/ADMIN`; revisar permisos finos |
| IAM-10 | Cuentas de servicio | `Parcial` | Variables de entorno; sin rotación formal |
| IAM-11 | Bloqueo por cuenta | `Parcial` | Rate limit por IP, no por cuenta |
| IAM-12 | Contraseñas filtradas | `No cumple` | Sin comprobación HIBP |

### 2.3 Protección de datos

| ID | Control | Estado | Evidencia / gap |
|---|---|---|---|
| DAT-01 | Clasificación de datos | `Parcial` | Este documento la inicia |
| DAT-02 | Cifrado en tránsito | `Cumple (código)` | HTTPS obligatorio, HSTS |
| DAT-03 | Cifrado en reposo | `No evaluado` | Depende del host/volumen |
| DAT-04 | Cifrado de backups | `No cumple` | No implementado |
| DAT-05 | Gestión de claves | `Parcial` | `ENCRYPTION_KEY`, `JWT_SECRET`; sin KMS/rotación |
| DAT-06 | Minimización | `Parcial` | GPS, salud y contacto de emergencia |
| DAT-07 | Retención y borrado | `No cumple` | Sin política ni automatización |
| DAT-08 | Borrado seguro | `No cumple` | Sin procedimiento |
| DAT-09 | Enmascarado en logs | `Parcial` | `maskEmail` en reset; revisar resto |
| DAT-10 | DLP | `No cumple` | Sin control de extracción |
| DAT-11 | Datos reales en pruebas | `Pendiente` | Debe prohibirse |

### 2.4 Aplicación

| ID | Control | Estado | Evidencia / gap |
|---|---|---|---|
| APP-01 | Validación de entrada | `Cumple (código)` | Joi en endpoints principales |
| APP-02 | Codificación de salida | `Cumple (código)` | React escapa; emails escapan variables |
| APP-03 | Autorización por objeto | `Parcial` | Comprobaciones de propiedad; auditoría continua |
| APP-04 | Prevención IDOR | `Parcial` | Corregidos varios; mantener tests |
| APP-05 | Rate limiting | `Cumple (código)` | Por IP y email; en memoria |
| APP-06 | CSRF | `Cumple (código)` | Bearer token, no cookies |
| APP-07 | CSP | `Parcial` | `unsafe-inline` en script/style |
| APP-08 | CORS | `Cumple (código)` | Lista y mismo origen; falla cerrado |
| APP-09 | Cabeceras de seguridad | `Cumple (código)` | Helmet, HSTS, nosniff, frame deny |
| APP-10 | Subidas | `Parcial` | Magic bytes, nombres por usuario; sin antivirus |
| APP-11 | SSRF | `Parcial` | Revisar URLs externas/avatares |
| APP-12 | Inyección SQL | `Cumple (código)` | Prisma; `$queryRaw` parametrizado |
| APP-13 | XSS | `Parcial` | CSP con inline; revisar HTML de plantillas |
| APP-14 | Dependencias | `Parcial` | `npm audit` puntual; sin CI continuo |
| APP-15 | Secretos en repo | `Parcial` | Historia antigua con `.env`; rotar/purgar |
| APP-16 | Logs de seguridad | `Parcial` | Morgan; sin SIEM |
| APP-17 | Auditoría de acciones | `Parcial` | `auditService` en `GlobalSettings` |
| APP-18 | Pruebas de seguridad | `No cumple` | Sin SAST/DAST/pentest |

### 2.5 Infraestructura

| ID | Control | Estado | Evidencia / gap |
|---|---|---|---|
| INF-01 | Hosting endurecido | `No evaluado` | Depende del proveedor |
| INF-02 | Parcheo | `Pendiente` | Sin proceso documentado |
| INF-03 | Segmentación de red | `No evaluado` | Coolify/Docker |
| INF-04 | Firewall/WAF | `No evaluado` | Posible Cloudflare |
| INF-05 | DDoS | `No evaluado` | Depende del proveedor |
| INF-06 | TLS | `Parcial` | Certificados por dominio; wildcard pendiente |
| INF-07 | Contenedores no-root | `Cumple (código)` | `su-exec node`, `cap_drop` |
| INF-08 | Escaneo de imágenes | `No cumple` | Sin Trivy/Grype |
| INF-09 | Límites de recursos | `Parcial` | Revisar Coolify |
| INF-10 | Backups | `No cumple` | Script parcial |
| INF-11 | Monitorización | `Parcial` | Healthcheck; sin alertas |
| INF-12 | Registro centralizado | `No cumple` | Sin SIEM |
| INF-13 | Gestión de secretos | `Parcial` | Variables de entorno |
| INF-14 | DNS/TLS wildcard | `Pendiente` | `*.xyonwork.com` |

### 2.6 Android

| ID | Control | Estado | Evidencia / gap |
|---|---|---|---|
| MOB-01 | Token en Keystore | `Cumple (código)` | `data/Storage.kt` |
| MOB-02 | HTTPS only | `Cumple (código)` | `network_security_config.xml` |
| MOB-03 | Sin logs sensibles | `Cumple (código)` | Sin logging interceptor |
| MOB-04 | Backup deshabilitado | `Cumple (código)` | `allowBackup=false` |
| MOB-05 | Certificate pinning | `Parcial` | Preparado, no activo |
| MOB-06 | Integridad de app | `No cumple` | Sin Play Integrity |
| MOB-07 | Root/jailbreak | `No cumple` | Sin detección |
| MOB-08 | Ofuscación | `Parcial` | R8/ProGuard |
| MOB-09 | Permisos mínimos | `Parcial` | Ubicación, alarmas exactas, biometría |
| MOB-10 | Data Safety | `Pendiente` | Google Play |
| MOB-11 | Actualizaciones | `Parcial` | Sin política de soporte |
| MOB-12 | URL de servidor dinámica | `Pendiente` | Diseño aprobado, sin implementar |

### 2.7 Continuidad e incidentes

| ID | Control | Estado | Evidencia / gap |
|---|---|---|---|
| BCP-01 | RPO/RTO definidos | `No cumple` | No definidos |
| BCP-02 | Backup cifrado | `No cumple` | No implementado |
| BCP-03 | Copia offsite | `No cumple` | No implementado |
| BCP-04 | Restauración probada | `No cumple` | Sin evidencia |
| BCP-05 | Plan de continuidad | `No cumple` | No existe |
| INC-01 | Runbook de incidentes | `No cumple` | Ver `07-incident-response.md` |
| INC-02 | Notificación 72 h | `No cumple` | Sin proceso |
| INC-03 | Registro de brechas | `No cumple` | Sin proceso |
| INC-04 | Simulacro | `No cumple` | Sin evidencia |

### 2.8 Proveedores y cadena de suministro

| ID | Control | Estado | Evidencia / gap |
|---|---|---|---|
| SUP-01 | Inventario de proveedores | `Parcial` | Lista inicial en `08` |
| SUP-02 | DPA con proveedores | `No cumple` | Pendiente |
| SUP-03 | Evaluación de riesgo | `No cumple` | Sin proceso |
| SUP-04 | Licencias OSS | `Pendiente` | Sin auditoría |
| SUP-05 | Vulnerabilidades | `Parcial` | `npm audit` puntual |
| SUP-06 | Salida de proveedor | `No cumple` | Sin plan |

### 2.9 Privacidad

| ID | Control | Estado | Evidencia / gap |
|---|---|---|---|
| PRV-01 | RoPA | `No cumple` | Plantilla en `02` |
| PRV-02 | Avisos de privacidad | `No cumple` | Plantilla en `09` |
| PRV-03 | DPA | `No cumple` | Plantilla en `03` |
| PRV-04 | DPIA | `No cumple` | Plantilla en `templates/` |
| PRV-05 | Derechos | `No cumple` | Sin herramientas |
| PRV-06 | Retención | `No cumple` | Sin política |
| PRV-07 | Cookies | `Parcial` | Sin banner; revisar necesidad |
| PRV-08 | Transferencias | `Pendiente` | Google Fonts/ui-avatars |
| PRV-09 | DPO | `Pendiente` | Evaluar |

## 3. Fortalezas verificables

- `backend/src/server.js`: Helmet, CSP, HSTS, `nosniff`, `frameAncestors`.
- `backend/src/server.js`: CORS cerrado y rate limiting.
- `backend/src/middleware/auth.js`: HS256, rol/departamento desde BD, usuario activo.
- `backend/src/controllers/fileController.js`: autorización por propietario, sin traversal.
- `backend/src/controllers/uploadController.js`: magic bytes, SVG bloqueado, nombres por usuario.
- `backend/src/services/auditService.js`: acciones auditables (aunque almacenamiento mejorable).
- `backend/src/utils/encryptionUtils.js`: cifrado de SMTP con `ENCRYPTION_KEY`.
- `Dockerfile` y `docker-compose.yaml`: no-root, `cap_drop`, `no-new-privileges`.
- `XyonEmpleadosApp/data/Storage.kt`: Keystore.
- `XyonEmpleadosApp/data/Network.kt`: sin logger, token solo al host propio.
- `XyonEmpleadosApp/res/xml/network_security_config.xml`: HTTPS only.

## 4. Brechas prioritarias

1. MFA admin/soporte y revocación de sesiones.
2. JWT web en `localStorage`.
3. Auditoría inmutable y separada.
4. Backups cifrados/offsite y restauración.
5. Derechos y retención.
6. DPIA geolocalización/salud.
7. DPA/avisos/términos.
8. Proveedores y transferencias.
9. Antivirus/DLP para documentos.
10. SAST/DAST/pentest y CI de seguridad.

## 5. Criterios de aceptación (MVP comercial)

- [ ] MFA obligatorio para `ADMIN`.
- [ ] Revocación de sesión y lista de dispositivos.
- [ ] `AuditLog` append-only con retención y consulta.
- [ ] Cookies `HttpOnly`/`SameSite` o mitigación equivalente para el token web.
- [ ] Backups cifrados con restore probado.
- [ ] Derechos: export, borrado/anonimización, rectificación.
- [ ] DPIA y medidas de geolocalización/salud.
- [ ] DPA, avisos, términos y subencargados.
- [ ] Runbook de incidentes y contacto de seguridad.
- [ ] Escaneo de dependencias e imágenes en CI.
- [ ] Pentest externo antes de clientes enterprise.

## 6. Métricas

- % de admins con MFA.
- Tiempo medio de aplicación de parches críticos.
- % de backups verificados/restaurados.
- Nº de hallazgos abiertos por severidad.
- Tiempo de detección/respuesta a incidentes.
- Cobertura de auditoría de acciones sensibles.
- Nº de accesos de soporte revisados.
