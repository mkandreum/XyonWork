# 07 — Respuesta a incidentes y brechas de datos

**Estado:** borrador · **Base:** RGPD arts. 33–34, LOPDGDD, buenas prácticas ISO 27035

## 1. Definiciones

- **Incidente de seguridad:** evento que compromete o puede comprometer la
  confidencialidad, integridad o disponibilidad.
- **Brecha de datos personales:** incidente que afecta a datos personales.
- **Incidente de cliente:** ocurre en la infraestructura del cliente (self-hosted).
- **Incidente de Xyon:** ocurre en la infraestructura gestionada por Xyon.

## 2. Roles

| Rol | Responsabilidad |
|---|---|
| Responsable de incidentes | Coordina, decide severidad y comunicación |
| Contacto de seguridad | Recibe alertas, activa el runbook |
| Contacto de privacidad/DPO | Evalúa riesgo para derechos y libertades |
| Responsable técnico | Contención, erradicación, recuperación |
| Responsable de comunicación | Cliente, afectados, prensa |
| Dirección | Decisiones legales/comerciales |
| Abogado/a | Notificación y comunicación |

Nombres y contactos: **pendiente de designar**.

## 3. Clasificación

| Severidad | Ejemplos | Plazo interno |
|---|---|---|
| S1 Crítica | Acceso masivo a nóminas, ransomware, fuga de BD | Inmediato; 1 h |
| S2 Alta | Acceso no autorizado a una cuenta admin, pérdida de datos | 4 h |
| S3 Media | Phishing sin éxito, malware contenido, error de configuración | 24 h |
| S4 Baja | Intento bloqueado, vulnerabilidad sin explotar | 72 h |

## 4. Fases

### 4.1 Detección

- Alertas de monitorización, logs, backups, antivirus, usuarios, proveedores.
- Canal único de reporte (email/telefono) y acuse.
- Registrar hora de detección.

### 4.2 Contención

- Revocar sesiones/tokens.
- Deshabilitar cuentas comprometidas.
- Aislar contenedores/servidores.
- Bloquear IPs/hosts.
- Preservar evidencias (no borrar logs).
- Cambiar secretos si procede.

### 4.3 Evaluación

- ¿Qué datos? ¿Cuántos? ¿De quién? ¿Cifrados?
- ¿Hay acceso, alteración o pérdida?
- ¿Riesgo para derechos y libertades?
- ¿Afecta a varios clientes?
- ¿Hay obligación de notificar a AEPD y afectados?

### 4.4 Notificación

| Destinatario | Cuándo | Plazo |
|---|---|---|
| Responsable (cliente) | Siempre que afecte a sus datos | Sin dilación indebida |
| AEPD | Brecha con riesgo para derechos | 72 h desde conocimiento |
| Afectados | Riesgo alto | Sin dilación |
| Autoridades/terceros | Si aplica | Según norma |

Como encargado, Xyon **no notifica a la AEPD por su cuenta** salvo que el contrato lo
indique; notifica al cliente y le asiste. El cliente decide.

Contenido mínimo de la notificación:

- naturaleza de la brecha;
- categorías y número aproximado de interesados;
- categorías y número aproximado de registros;
- consecuencias probables;
- medidas adoptadas/propuestas;
- contacto.

### 4.5 Erradicación y recuperación

- Corregir la causa.
- Parchear, rotar claves, restaurar backups.
- Verificar integridad.
- Monitorizar recaídas.
- Volver a operar con validación.

### 4.6 Post-incidente

- Informe sin datos personales innecesarios.
- Lecciones aprendidas.
- Acciones correctivas con responsable y fecha.
- Actualizar riesgos, controles y runbook.
- Comunicación interna.

## 5. Evidencias

- Logs con timestamps y zona horaria.
- Capturas, hashes, imágenes forenses.
- Cadena de custodia.
- Registro de acciones y personas.
- No modificar evidencias originales.

## 6. Ransomware

- Aislar, no pagar.
- Comprobar backups inmutables/offsite.
- Restaurar en entorno limpio.
- Rotar todas las credenciales.
- Revisar persistencia y accesos.
- Notificar según corresponda.

## 7. Proveedores

- Cláusula de notificación en DPA.
- Contacto de seguridad.
- Plazos.
- Xyon notifica al cliente; el proveedor a Xyon.
- Registrar el incidente.

## 8. Simulacros

- Al menos uno anual.
- Escenario: fuga de nóminas, ransomware, pérdida de BD, cuenta admin comprometida.
- Medir detección, contención, comunicación y restore.
- Documentar mejoras.

## 9. Plantilla de registro

Ver [`templates/informe-incidente.md`](templates/informe-incidente.md).

Campos:

- ID, fecha/hora de detección;
- detectado por;
- severidad;
- sistemas afectados;
- datos/interesados;
- causa;
- medidas;
- notificaciones;
- evidencias;
- estado;
- acciones;
- responsable.

## 10. Checklist

- [ ] Contactos y roles designados.
- [ ] Canal de reporte.
- [ ] Runbook aprobado.
- [ ] Plantillas de notificación.
- [ ] Registro de brechas.
- [ ] Backup/restore probado.
- [ ] Logs retenidos.
- [ ] DPA con plazos de notificación.
- [ ] Simulacro realizado.
- [ ] Revisión anual.
