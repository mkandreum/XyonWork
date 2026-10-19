# AGENTS.md — Compliance & Security Pack

Instrucciones para cualquier IA o persona que revise, implemente o audite este paquete.
El objetivo es mantener una fuente de verdad única, trazable y segura.

## 1. Lee antes de actuar

Orden mínimo:

1. `README.md`
2. `14-ai-handbook.md` (contexto completo y decisiones)
3. `00-executive-summary.md`
4. `01-legal-applicability.md`
5. `02-data-map-ropa.md`
6. `04-security-baseline.md`
7. `10-audit-findings.md`

Si vas a tocar backups: `06-backup-dr.md` y `15-implementation-plan.md`.
Si vas a tocar login Android o multiempresa: `14-ai-handbook.md`,
`15-implementation-plan.md` y `11-commercialization-checklist.md`.
Si vas a tocar fichajes: `05-registro-horario.md`.
Si vas a tomar una decisión de producto: `16-decision-log.md`.
Si necesitas el prompt de arranque: `AI_PROMPT.md`.

## 2. Reglas

- **No inventes cumplimiento legal.** Si no hay evidencia, escribe `Pendiente` o
  `No evaluado`.
- **No des asesoramiento legal definitivo.** Usa "requiere revisión legal" cuando
  corresponda.
- **Cita evidencia**: `ruta:línea`, función o documento.
- **No incluyas secretos**, tokens, contraseñas, datos personales reales ni volcados de
  producción en la documentación.
- **No debilites controles** para "hacer que funcione": HTTPS, cifrado, autorización,
  auditoría, backups.
- **No apliques cambios de código** sin que el usuario lo pida. Este pack es
  documentación; la implementación va aparte.
- **Idioma**: español para la documentación; identificadores de código en inglés.
- **Formato**: Markdown, tablas para matrices, estados normalizados.
- **Trazabilidad**: cada hallazgo debe tener ID, severidad, evidencia, riesgo,
  recomendación y estado.

## 3. Cómo clasificar hallazgos

| Severidad | Criterio |
|---|---|
| P0 / Crítica | Impide vender, expone datos sensibles o incumple una obligación legal básica |
| P1 / Alta | Riesgo relevante de seguridad, pérdida de datos o incumplimiento probable |
| P2 / Media | Debilidad que debe corregirse antes de escalar |
| P3 / Baja | Mejora de higiene, rendimiento o documentación |

Un hallazgo legal no se cierra solo con código: puede necesitar contrato, aviso, DPIA o
revisión jurídica.

## 4. Cómo actualizar

1. Abre el documento afectado y localiza la fila o sección.
2. Cambia el estado y añade la evidencia.
3. Si es un hallazgo nuevo, añádelo a `10-audit-findings.md` con el siguiente ID libre.
4. Añade la fecha y el cambio en el historial del `README.md`.
5. Si el cambio afecta a varios documentos, actualiza todos.

## 5. Contexto técnico rápido

- Web/backend: React + Vite + Express + Prisma/PostgreSQL.
- Android: Kotlin + Compose + Hilt + Retrofit + DataStore.
- Despliegue: Docker/Coolify, una instancia por empresa.
- Autenticación: JWT HS256, 24 h, `Authorization: Bearer`.
- Roles: `EMPLOYEE`, `MANAGER`, `ADMIN`.
- Archivos: `uploads/public` (logos/avatares) y `uploads/private` (nóminas/justificantes).
- Datos sensibles: nóminas, justificantes médicos, geolocalización de fichajes.
- No hay multitenencia en una sola BD: el aislamiento es por instancia.

## 6. Comandos de verificación

```bash
# Web/backend
npm install
npx tsc --noEmit
npm run build
cd backend && npm install && npm start

# Android
cd XyonEmpleadosApp
./gradlew assembleDebug
./gradlew testDebugUnitTest
./gradlew lintDebug
```

No ejecutes despliegues ni toques producción sin autorización explícita.

## 7. Qué debe devolver una revisión

- Resumen ejecutivo de 5–10 líneas.
- Hallazgos nuevos o cambios de estado, con evidencia.
- Riesgos legales que requieren abogado/a.
- Cambios recomendados en código, contratos o documentación.
- Pruebas realizadas y limitaciones.
- Siguiente paso concreto.

## 8. Límites

- Esta revisión no sustituye una auditoría de seguridad formal, un test de penetración,
  una certificación ISO 27001/SOC 2 ni el dictamen de un abogado/a.
- La configuración real de Coolify, DNS, TLS, backups y hosting no está en el
  repositorio; si no se ha verificado, se marca `No evaluado`.
