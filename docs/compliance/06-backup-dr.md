# 06 — Backup, restauración y continuidad

**Estado:** borrador · **Base:** `scripts/backup.sh`, `scripts/restore.sh`,
`docker-compose.yaml`, `backend/prisma/runMigrations.js`

> Los backups no son opcionales: contienen nóminas, justificantes médicos y fichajes.
> Un backup no verificado no cuenta como backup.

## 1. Conceptos separados

| Capa | Qué es | Herramienta | Frecuencia |
|---|---|---|---|
| Backup automático | BD + `uploads` cifrados, locales y offsite | `pg_dump`/`pgBackRest` + `restic` | Diaria/6 h |
| Export lógico | ZIP completo bajo demanda | App/CLI | Mensual o petición |
| Snapshot/DR | Imagen de VM/volumen | Proveedor/Proxmox/LVM/ZFS | Diaria/semanal |

El export ZIP **no sustituye** al backup automático.

## 2. RPO/RTO

Definir por plan:

| Plan | RPO | RTO | Técnica |
|---|---|---|---|
| Básico | 24 h | 4–8 h | Dump diario + restore manual |
| Profesional | 1–6 h | 2–4 h | Dump cada 6 h + offsite |
| Premium | 5–15 min | 1–2 h | `pgBackRest` + WAL/PITR + réplica |

RPO = datos que se pueden perder. RTO = tiempo para volver a operar.

## 3. Qué hay que copiar

1. **PostgreSQL**: usuarios, fichajes, nóminas, vacaciones, ajustes, auditoría.
2. **`uploads/`**: nóminas PDF, justificantes, logos, avatares, noticias.
3. **Configuración**: `FRONTEND_URL`, `COMPANY`/dominio, versión de app.
4. **Secretos** (separado y cifrado): `ENCRYPTION_KEY`, `JWT_SECRET`, `VAPID_*`,
   `POSTGRES_PASSWORD`, `SMTP_PASSWORD` si no está en BD.
5. **Metadatos**: versión de app, migraciones aplicadas, fecha, checksums.

No incluir en el ZIP de datos: `.env`, claves, tokens, backups antiguos.

> **Crítico:** la contraseña SMTP está cifrada en BD con `ENCRYPTION_KEY`. Si restauras
> con otra clave, no se puede descifrar. Guarda la clave en un gestor de secretos y
> restáurala junto con el backup (en un bundle separado).

## 4. Arquitectura recomendada

```
Instancia cliente
  ├── pg_dump -Fc  ──► /backups/local/db/
  ├── restic backup uploads ──► /backups/local/files/
  └── restic/rclone ──► S3/B2/MinIO (cifrado, object lock)

Servidor central (opcional)
  ├── metadatos, estado, alertas
  ├── buckets por cliente (solo cifrado)
  └── panel de restore (sin claves o con escrow auditado)
```

### Herramientas

- **PostgreSQL**: `pg_dump -Fc` (simple) o `pgBackRest` (incremental + PITR).
- **Archivos**: `restic` o `borg` (dedup, cifrado, incremental).
- **Snapshots**: LVM/ZFS/Btrfs o snapshot del proveedor.
- **Offsite**: Backblaze B2, Hetzner, Wasabi, S3, MinIO.
- **Monitorización**: Healthchecks.io, Uptime Kuma, alertas por email/Slack.
- **Orquestación**: systemd timer en el host o contenedor `backup` separado.

No usar cron dentro del contenedor de la app. No montar el socket de Docker en el
contenedor de backup.

## 5. Cifrado y claves

- TLS para la transmisión.
- Cifrado nativo de `restic`/`pgBackRest` o `age` para ZIP.
- Claves **por cliente**; no una clave maestra compartida.
- Clave fuera del servidor de backups.
- Rotación documentada.
- Escrow: decidir si Xyon puede restaurar sin el cliente.
- Si se pierde la clave, los datos son irrecuperables.
- Object lock/immutabilidad para ransomware.
- Credenciales de backup separadas de las de la app.

## 6. Export ZIP desde administración

### Contenido

```
export-<tenant>-<YYYYMMDD-HHMMSS>/
  manifest.json
  db.dump              # pg_dump -Fc
  uploads/
    public/
    private/
  schema-version.txt
  checksums.sha256
```

`manifest.json`:

```json
{
  "tenant": "acme",
  "domain": "acme.xyonwork.com",
  "createdAt": "2026-10-19T12:00:00Z",
  "appVersion": "7.0",
  "schemaVersion": "006",
  "counts": { "users": 0, "payrolls": 0, "fichajes": 0 },
  "encryption": "age|gpg|none",
  "notes": ""
}
```

### Reglas

- Solo `ADMIN`, con reautenticación y MFA.
- Generación asíncrona; no bloquear la request.
- Fuera de la carpeta pública; enlace temporal.
- Cifrado con contraseña/clave pública; contraseña mostrada una vez.
- Auditoría de quién exporta y cuándo.
- Borrado del temporal tras la descarga.
- No incluir secretos.
- Verificar checksums al restaurar.
- Probar el restore en un entorno limpio.

### Consistencia

- Ideal: modo mantenimiento o snapshot del volumen.
- Si no: `pg_dump` primero, luego `uploads`; aceptar posible desfase y documentarlo.
- Nunca copiar el directorio de datos de Postgres en caliente.

## 7. Restauración

### Runbook

1. Provisionar instancia nueva con la **misma versión** de app.
2. Configurar variables de entorno y secretos:
   - misma `ENCRYPTION_KEY` (o re-cifrar SMTP);
   - `JWT_SECRET` nuevo (invalida sesiones) o el mismo;
   - `VAPID_*` (si cambian, las suscripciones push se invalidan);
   - `FRONTEND_URL` del dominio correcto.
3. Restaurar `db.dump` con `pg_restore`.
4. Restaurar `uploads/` y corregir propietario/permisos.
5. Ejecutar migraciones.
6. Verificar `/api/health`, login, nóminas, fichajes y descargas.
7. Cambiar DNS.
8. Mantener el servidor anterior en solo lectura 24–48 h.
9. Documentar el incidente y el resultado.

### Comandos de referencia

```bash
# Backup
pg_dump -Fc -d "$DATABASE_URL" -f db.dump
restic backup /app/uploads

# Restore
pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" db.dump
restic restore latest --target /
```

Adaptar a Coolify; no usar nombres de contenedor fijos.

## 8. Backup central para clientes (opcional de pago)

- Cada instancia empuja a un bucket/prefijo por cliente.
- El servidor central solo guarda cifrado y metadatos.
- Panel: última copia, tamaño, estado, errores, botón de restore.
- Claves: cliente, Xyon o escrow; documentar.
- Object lock y retención.
- Aislamiento: un cliente no puede ver ni restaurar otro.
- Alertas si no hay copia en X horas.
- Prueba de restauración por cliente.
- Coste: almacenamiento + transferencia + operación.

Alternativa: usar un proveedor gestionado (B2/S3) y no construir servidor propio.

## 9. Retención

Propuesta:

- 7 diarios.
- 4 semanales.
- 12 mensuales.
- 1–4 años para datos con retención legal (fichajes/nóminas), según cliente.
- Backups de migración: 5 últimos (ya existe).
- Borrado seguro al finalizar el contrato, con certificado.

## 10. Monitorización y pruebas

- Alerta si no hay backup correcto en 26 h.
- Alerta si el tamaño cambia > 30 %.
- `restic check` periódico.
- `pg_restore --list` para validar el dump.
- Restauración completa mensual/trimestral en entorno limpio.
- Prueba de login y descarga de una nómina.
- Registro de resultados.
- Simulacro de ransomware.

## 11. Estado actual del proyecto (actualizado 2026-10-19)

| Elemento | Estado | Evidencia |
|---|---|---|
| Dump BD | `Cumple (código)` | Servicio `backup` (`backup/xyon-backup.sh`): `pg_dump -Fc` + comprobación con `pg_restore --list` + `manifest.json` con SHA-256 |
| `uploads` | `Cumple (código)` | Mismo snapshot restic que la BD; excluye `uploads/backups` |
| Cifrado | `Cumple (código)` | restic (AES-256) en el repositorio + nóminas/justificantes cifrados en reposo por la app (`services/fileVault.js`) |
| Offsite | `Configurable` | `BACKUP_OFFSITE_REPOSITORY` (S3 compatible); sin él solo hay copia local y el log lo avisa |
| Retención | `Cumple (código)` | 7 diarias / 4 semanales / 12 mensuales (configurable) |
| Restore | `Cumple (código)` | `xyon-backup restore [snapshot]`: copia previa, `pg_restore --clean --single-transaction`, ficheros |
| Restore probado | `Parcial` | Script probado con restic real y PostgreSQL simulado; **falta un simulacro en Docker real** |
| Monitorización | `Configurable` | `BACKUP_HEALTHCHECK_URL` (start / éxito / fail) |
| Object lock | `Pendiente` | Activarlo en el bucket offsite (B2/S3/Wasabi) |
| Export ZIP admin | `Pendiente` | Tras MFA (ADR-017) |
| Backup pre-migración | `Cumple (código)` | `backend/prisma/runMigrations.js` (en claro dentro del volumen: SEC-042) |
| `scripts/backup.sh`, `scripts/restore.sh` | `Obsoletos` | Solo BD y sin cifrar; se mantienen por compatibilidad |

### 11.1 Puesta en marcha (por instancia en Coolify)

Variables nuevas del stack:

| Variable | Obligatoria | Qué es |
|---|---|---|
| `BACKUP_PASSWORD` | **Sí** | Clave del repositorio restic. Sin ella **no hay copias** |
| `BACKUP_OFFSITE_REPOSITORY` | Recomendada | p. ej. `s3:https://s3.eu-central-003.backblazeb2.com/xyon-backups/acme` |
| `BACKUP_S3_ACCESS_KEY_ID` / `BACKUP_S3_SECRET_ACCESS_KEY` | Con offsite | Credenciales **solo de ese bucket/prefijo** |
| `BACKUP_OFFSITE_PASSWORD` | No | Clave distinta para el offsite (por defecto `BACKUP_PASSWORD`) |
| `BACKUP_HEALTHCHECK_URL` | Recomendada | URL de healthchecks.io / Uptime Kuma (push) |
| `BACKUP_INTERVAL_HOURS` | No | Por defecto 24 |
| `BACKUP_HOST_TAG` | No | Nombre del cliente en los snapshots (p. ej. `acme`) |

Comandos (desde el servidor o la terminal del contenedor en Coolify):

```bash
docker compose run --rm backup once        # copia ahora
docker compose run --rm backup snapshots   # listar copias
docker compose run --rm backup check       # verificar integridad
```

### 11.2 Restaurar

1. Parar la app (`app`) para que no escriba durante la restauración.
2. Ejecutar, montando el volumen de ficheros **con escritura** en `/restore-uploads`
   (en Coolify el nombre del volumen lleva el prefijo del proyecto):

```bash
docker compose run --rm -e RESTORE_CONFIRM=SI -v <proyecto>_uploads:/restore-uploads backup restore latest
```

3. Arrancar la app con **los mismos** `ENCRYPTION_KEY` y `JWT_SECRET` que tenía la instancia.
4. Comprobar: login, una nómina (pide contraseña y se abre), un fichaje, ajustes.

El script guarda antes una copia `pre-restore` de la BD actual y `pg_restore` va en una sola
transacción: si falla, la BD queda como estaba.

### 11.3 Paquete de secretos (fuera del servidor)

Sin estos valores los datos restaurados no sirven (nóminas y SMTP cifrados con `ENCRYPTION_KEY`):

- `ENCRYPTION_KEY`, `JWT_SECRET`, `POSTGRES_PASSWORD`, `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`
- `BACKUP_PASSWORD` (y `BACKUP_OFFSITE_PASSWORD` si se usa)
- Credenciales del bucket offsite

Guardarlos en un gestor de secretos (Bitwarden/1Password/Vault) por cliente, **nunca** en el
mismo servidor ni en el bucket de las copias.

## 12. Checklist

- [ ] RPO/RTO definidos por plan.
- [x] Backup BD diario/cada 6 h (código).
- [x] Backup `uploads` diario (código).
- [x] Cifrado en tránsito y reposo (código).
- [ ] Copia local + offsite (local hecha; offsite al configurar el bucket).
- [ ] Object lock/inmutabilidad.
- [ ] Claves por cliente y escrow decidido.
- [ ] Monitorización y alertas (configurar `BACKUP_HEALTHCHECK_URL`).
- [ ] Restore probado y documentado.
- [ ] Runbook y contactos.
- [ ] Export ZIP cifrado.
- [ ] Retención legal y borrado certificado.
- [ ] Backup de secretos separado (procedimiento en 11.3).
- [ ] Simulacro anual.
