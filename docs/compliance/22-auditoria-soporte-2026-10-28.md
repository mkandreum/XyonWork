# Auditoría del acceso de soporte (STRIDE + SAST) — 2026-10-28

Alcance: flujo completo XyonWorkMonitor (Aplicaciones → Soporte) → `/soporte` → `supportAccess` / `auth.js` en XyonWork.
Método: modelado STRIDE del flujo, revisión estática manual de los módulos afectados y `npm audit` de ambos backends.
No se ha usado ninguna herramienta externa de SAST (Semgrep/CodeQL no instaladas en esta máquina).

## Hallazgos y estado

| # | STRIDE | Hallazgo | Gravedad | Estado |
|---|--------|----------|----------|--------|
| 1 | Elevation of privilege / Repudiation | La cuenta técnica de soporte es ADMIN y podía crear usuarios, cambiar roles/contraseñas, resetear MFA, generar invitaciones o cambiar ajustes: acceso permanente que sobrevive a la caducidad del código. | Alta | **Corregido**: `isBlockedForSupport` bloquea escrituras en `/admin/users*`, `/admin/invites*` y `/admin/settings*` (lectura permitida). Tests añadidos. |
| 2 | Spoofing | Canje no atómico: dos peticiones simultáneas con el mismo código podían ganar ambas (leer → comprobar → guardar). | Media | **Corregido**: compare-and-swap (`updateMany` sobre el valor leído). Test de carrera añadido. |
| 3 | DoS (dependencias) | `body-parser` <1.20.9 y `multer` 2.0–2.4.0 (altas), `ip-address`, `nodemailer`, `qs` (moderadas). | Alta | **Corregido** con `npm audit fix` (0 vulnerabilidades en ambos backends). |
| 4 | Information disclosure | El código viaja en el fragmento de URL (`#c=`), se borra con `history.replaceState` antes de canjearlo y nunca llega al servidor del Monitor. | — | Correcto, sin cambios. |
| 5 | Spoofing | Código de ~60 bits, comparación en tiempo constante, solo se guarda el hash, limitado por `authLimiter`. | — | Correcto. |
| 6 | Tampering | `public_url` del Monitor solo acepta origen `https` y se fija una vez desde el enrolado (`COALESCE`). | Baja | Aceptado: un despliegue con su clave comprometida podría apuntar a otro dominio, pero el código es de un solo uso y lo da la propia empresa. |
| 7 | Spoofing / Elevation of privilege | (Ronda 2, método de `cloudflare/security-audit-skill`: recorrer emitir → guardar → consumir → revocar y todas las puertas a la misma identidad.) El email de la cuenta técnica de soporte se podía registrar con un código de invitación o crear desde admin antes del primer acceso; el middleware daba rol ADMIN a cualquier cuenta con ese email, activa o no. | Media | **Corregido**: el registro y la creación de usuarios rechazan ese email y el middleware solo acepta la cuenta técnica si está dada de baja. |

Ronda 2: se aplicó la guía de autenticación web de la skill de Cloudflare, en modo guía (sin la auditoría completa de seis fases con subagentes). Resultado: un único punto de verificación de JWT (`auth.js`), restablecimiento de contraseña bloqueado para cuentas dadas de baja y token de sesión de 24 h acotado por `until` y `tokenVersion`.

## Pendiente / límites
- Lectura de datos: durante la sesión el soporte ve datos de la empresa (por diseño: la empresa lo pide y lo ve en el registro). Los campos sensibles se descifran para quien lee.
- El registro de auditoría no es inmutable; el soporte no tiene ninguna ruta para borrarlo, pero no hay firma/encadenado de entradas.
- No se ha probado el flujo de extremo a extremo contra un despliegue real.
