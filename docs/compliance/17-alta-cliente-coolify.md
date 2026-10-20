# 17 — Alta de un cliente en Coolify (runbook)

**Estado:** operativo · **Fecha:** 2026-10-20 · **Decisiones:** ADR-001, ADR-002, ADR-018

Cada cliente = una instancia propia (app + PostgreSQL + copias) con secretos propios.
Tiempo objetivo: < 15 minutos.

## 0. Una sola vez (infraestructura)

| Qué | Cómo |
|---|---|
| DNS comodín | `*.xyonwork.com` → IP del servidor Coolify (registro A) |
| TLS | Coolify/Traefik emite un certificado por subdominio (Let's Encrypt HTTP-01) o comodín con DNS-01 |
| Bucket de copias | Proveedor S3 compatible **en la UE** (Backblaze B2 EU, Hetzner, Wasabi EU, Scaleway), con *object lock* |
| Monitorización | Cuenta en healthchecks.io o Uptime Kuma (push) |
| Gestor de secretos | Bitwarden / 1Password / Vault con una carpeta por cliente |

## 1. Generar la configuración del cliente

```bash
node deploy/new-tenant.cjs acme --company "Acme Logística S.L." --plan profesional --admin-email rrhh@acme.es
```

- Valida el código (mismas reglas que la app: minúsculas, números, guiones; reservados `app`, `api`,
  `admin`, `www`…).
- Crea `deploy/tenants/acme.env` (permisos 600, **fuera de git**) con secretos únicos:
  `JWT_SECRET`, `ENCRYPTION_KEY`, `POSTGRES_PASSWORD`, `BACKUP_PASSWORD`, contraseña inicial del admin.
- Apunta el cliente en `deploy/tenants/registry.json`.
- Dominio propio: `--domain rrhh.acme.com` (el cliente crea un CNAME a tu servidor).

## 2. Crear la instancia en Coolify

1. **New Resource → Docker Compose** desde el repositorio `XyonEmpleados`, rama `main`.
2. **Environment Variables:** pegar el contenido de `acme.env`.
3. **Domains:** servicio `app` → `https://acme.xyonwork.com` (puerto 3000). Los servicios `db` y
   `backup` no llevan dominio.
4. **Copias:** rellenar `BACKUP_S3_ACCESS_KEY_ID/SECRET` con una clave **limitada a
   `xyon-backups/acme`** y `BACKUP_HEALTHCHECK_URL`. Plan básico: solo copia local.
5. **Deploy.** El primer arranque crea el esquema, el admin inicial y cifra los ficheros.

## 3. Comprobar

- `https://acme.xyonwork.com/api/public/instance` devuelve el nombre del cliente.
- Entrar con `ADMIN_EMAIL` + contraseña inicial → la app pide **activar la verificación en dos
  pasos** → cambiar la contraseña.
- Ajustes → nombre y logo de la empresa, SMTP, departamentos.
- Ajustes → **App móvil**: descargar el QR y enviarlo a RRHH del cliente.
- Ajustes → **Códigos de invitación** para los empleados.
- Terminal del servicio `backup` en Coolify: `xyon-backup once` y `xyon-backup snapshots`.

## 4. Cerrar

- Guardar en el gestor de secretos: `ENCRYPTION_KEY`, `JWT_SECRET`, `POSTGRES_PASSWORD`,
  `BACKUP_PASSWORD`, credenciales del bucket.
- **Borrar `deploy/tenants/acme.env`** del equipo.
- Firmar el DPA con el cliente (docs/legal/) y anotar la fecha en `registry.json`.

## 5. Baja de un cliente

1. Export completo cifrado (Ajustes → Copias y exportación) y entrega al cliente con la frase por
   otro canal.
2. Según contrato: conservar copias el plazo pactado (bloqueadas) y después borrar instancia,
   volúmenes y prefijo del bucket. Registrar la fecha (certificado de borrado).

## Automatización con la API de Coolify (pendiente)

La API de Coolify cambia entre versiones; no se ha automatizado sin poder probarla contra el
servidor real. El script deja todo listo para pegar; automatizar los pasos 2.1–2.5 con
`COOLIFY_URL` + token es el siguiente paso cuando haya acceso de prueba.
