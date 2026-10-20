# XyonEmpleados — Compliance & Security Pack

**Estado:** borrador de trabajo · **Versión:** 0.1 · **Fecha:** 2026-10-19

Este paquete reúne el análisis legal, la auditoría técnica inicial y las decisiones de
producto necesarias para comercializar XyonEmpleados y XyonEmpleadosApp. Está pensado
para que otra IA o una persona (abogado/a, DPO, consultor/a de seguridad) pueda revisar,
corregir y continuar el trabajo sin perder contexto.

> **Aviso:** esto no es asesoramiento jurídico. Es una guía técnica y de cumplimiento.
> Antes de vender, contratar o publicar textos legales, un abogado/a especializado en
> protección de datos y derecho laboral español debe revisar los documentos marcados
> como `Pendiente de revisión legal`.

---

## 1. Alcance

| Elemento | Descripción |
|---|---|
| Producto web/backend | `XyonEmpleados`: React 19 + TypeScript + Vite, Express + Prisma/PostgreSQL |
| App Android | `XyonEmpleadosApp`: Kotlin, Jetpack Compose, Hilt, Retrofit, DataStore |
| Despliegue previsto | Coolify + Docker, una instancia por cliente, subdominio `cliente.xyonwork.com` |
| Datos tratados | Empleados, fichajes, vacaciones, nóminas, justificantes, documentos, geolocalización, notificaciones |
| Modelo comercial | SaaS B2B por empresa, con opción de dominio propio y export/backup |
| Mercado inicial | España (UE) |

## 2. Decisiones de producto ya tomadas

1. **Una instancia y una base de datos por empresa** (single-tenant por instancia).
2. **El dominio asignado es el identificador de la empresa**:
   - `acme` → `https://acme.xyonwork.com`
   - `rrhh.acme.com` → dominio completo del cliente.
3. **Onboarding Android** con tres métodos: código/dominio, URL completa o QR.
4. El nombre visible de la empresa se obtiene del servidor (`/api/public/logo`), no se
   deriva del dominio.
5. **Backups**: automáticos de BD + `uploads`, cifrados, con copia local y offsite;
   export ZIP completo desde administración como complemento.
6. La app Android seguirá apuntando por defecto al servidor actual para no romper a los
   usuarios existentes; el cambio de servidor será opcional/forzado solo en alta nueva.

## 3. Mapa de documentos

| Documento | Para qué sirve |
|---|---|
| [`00-executive-summary.md`](00-executive-summary.md) | Veredicto, bloqueantes y plan por fases |
| [`01-legal-applicability.md`](01-legal-applicability.md) | Normativa aplicable y obligaciones |
| [`02-data-map-ropa.md`](02-data-map-ropa.md) | Registro de actividades de tratamiento y retención |
| [`03-roles-dpa.md`](03-roles-dpa.md) | Responsable/encargado, DPA y contratos |
| [`04-security-baseline.md`](04-security-baseline.md) | Controles de seguridad exigibles |
| [`05-registro-horario.md`](05-registro-horario.md) | Cumplimiento del registro de jornada en España |
| [`06-backup-dr.md`](06-backup-dr.md) | Backup, cifrado, offsite, restauración y DR |
| [`07-incident-response.md`](07-incident-response.md) | Brechas de datos e incidentes de seguridad |
| [`08-vendors-subprocessors.md`](08-vendors-subprocessors.md) | Proveedores, subencargados y transferencias |
| [`09-privacy-terms-templates.md`](09-privacy-terms-templates.md) | Políticas, avisos, términos y DPA |
| [`10-audit-findings.md`](10-audit-findings.md) | Hallazgos de la auditoría inicial y remediación |
| [`11-commercialization-checklist.md`](11-commercialization-checklist.md) | Checklist para vender y para enterprise |
| [`12-roadmap.md`](12-roadmap.md) | Plan de ejecución con dependencias |
| [`13-guia-legal-explicada.md`](13-guia-legal-explicada.md) | Explicación legal en lenguaje claro |
| [`14-ai-handbook.md`](14-ai-handbook.md) | Contexto completo para otra IA/persona |
| [`15-implementation-plan.md`](15-implementation-plan.md) | Plan técnico por fases y criterios de aceptación |
| [`16-decision-log.md`](16-decision-log.md) | Registro de decisiones (ADR) |
| [`AI_PROMPT.md`](AI_PROMPT.md) | Prompt listo para iniciar una sesión de IA |
| [`AGENTS.md`](AGENTS.md) | Instrucciones para la siguiente IA/persona |
| [`templates/`](templates/) | Plantillas de RoPA, proveedores, DPIA e incidentes |

### Para una IA nueva

Empieza por [`14-ai-handbook.md`](14-ai-handbook.md) y [`AI_PROMPT.md`](AI_PROMPT.md).
Después lee `AGENTS.md`, `10-audit-findings.md` y el documento del área que vayas a tocar.

## 4. Convenciones

### Estados

| Estado | Significado |
|---|---|
| `Cumple (código)` | Hay implementación verificable en el repositorio |
| `Parcial` | Existe algo, pero falta un requisito |
| `No cumple` | No existe control o es insuficiente |
| `Pendiente` | Requiere decisión, documento o revisión legal |
| `No evaluado` | Fuera del alcance de esta revisión (p. ej. penetración) |
| `No aplica` | Justificado en el documento |

### Evidencia

Las referencias son relativas al repositorio `XyonEmpleados` salvo que se indique
`XyonEmpleadosApp/...`. Formato: `ruta:línea` o `ruta (función)`.

### Regla de oro

**El código y la configuración real mandan sobre este documento.** Si cambia el código,
hay que actualizar el estado y la evidencia. Si hay contradicción, se abre un hallazgo,
no se asume cumplimiento.

## 5. Preguntas abiertas

1. ¿La sociedad que vende el producto ya existe? ¿Nombre, NIF, domicilio y datos de
   contacto para LSSI?
2. ¿El cliente es siempre empresa/autónomo o habrá consumidores?
3. ¿El hosting será propio en la UE, de un proveedor con DPA y región UE?
4. ¿Se ofrecerá dominio propio y on-premise desde el primer cliente?
5. ¿Quién custodiará las claves de backup: el cliente, Xyon o ambos?
6. ¿Se usará un proveedor de email transaccional? ¿Cuál y en qué región?
7. ¿Habrá FCM/push, pagos, analítica o IA en el producto?
8. ¿Se exigirá MFA a administradores? ¿Se ofrecerá SSO enterprise?
9. ¿Qué retención legal aplica a nóminas y fichajes según el convenio de cada cliente?
10. ¿Se contratará un DPO externo y un abogado/a para revisar el pack?

## 6. Cómo actualizar este paquete

1. Lee `AGENTS.md`.
2. Si cambias código, actualiza el documento afectado y `10-audit-findings.md`.
3. No marques nada como `Cumple` sin evidencia en código o en un documento firmado.
4. No incluyas secretos, datos personales reales ni credenciales en estos documentos.
5. Añade una entrada en el historial de cambios de este README.

## 7. Historial

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-10-19 | 0.1 | Creación del paquete inicial y auditoría de alto nivel |
| 2026-10-19 | 0.2 | Guía legal explicada, handbook para IA, plan técnico, decision log y prompt |
| 2026-10-19 | 0.3 | Paquete movido al repo; plan revisado contra el código (ADR-014 a ADR-019); fase 1 implementada; hallazgos SEC-051 a SEC-054 |
| 2026-10-20 | 0.4 | Backups (restic), nóminas con contraseña y cifradas, informes PDF/CSV, correos con marca; ADR-020 a ADR-022; SEC-055 a SEC-058 |
| 2026-10-20 | 0.5 | Fases 3–9, auditoría final (19), copias explicadas (20), alta de clientes (17), docs/legal/ |
| 2026-10-20 | 0.6 | Planes en el producto (18): `XYON_PLAN`, módulos, límites y cómo activarlos |
