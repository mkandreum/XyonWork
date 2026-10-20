# 20 — Copias de seguridad: cómo funcionan (explicado)

**Para:** dirección, comercial y clientes · **Detalle técnico:** `06-backup-dr.md`

Hay **tres capas** que se complementan. Ninguna sustituye a las otras.

## 1. Copia automática diaria (siempre activa)

- **Qué copia:** toda la base de datos (empleados, fichajes, ausencias, nóminas, ajustes,
  auditoría) y todos los documentos (nóminas PDF, justificantes, logos).
- **Cuándo:** cada día (configurable a cada 6 h en el plan Empresa), sin que nadie haga nada.
- **Cómo:** un contenedor `backup` dentro de la instalación del cliente usa *restic*: guarda solo
  lo que cambia (incremental), cifrado con AES-256 y con una clave propia de cada cliente.
- **Cuánto se guarda:** 7 copias diarias, 4 semanales y 12 mensuales. Las antiguas se borran solas.
- **Comprobación:** cada domingo verifica una muestra de los datos; si una copia falla, avisa
  (healthchecks).

## 2. Copia fuera del servidor (planes Profesional y Empresa)

- Cada copia se envía **cifrada** a un almacenamiento externo en la UE (Backblaze, Hetzner,
  Wasabi…), en una carpeta exclusiva del cliente.
- El proveedor de almacenamiento **no puede leerla**: solo ve datos cifrados.
- Con *object lock* activado, ni un atacante con acceso al servidor puede borrarlas.
- Si el servidor se pierde por completo (incendio, ransomware, error), se restaura desde aquí.

## 3. Export completo cifrado (lo que pediste como "ZIP")

- El administrador lo descarga desde **Ajustes → Copias y exportación**: un único archivo
  `.xyonbackup` con la base de datos y todos los documentos.
- Se cifra con una **frase que elige el administrador** y que no se guarda en ningún sitio.
- Pide la contraseña del administrador (que ya usa verificación en dos pasos) y queda registrado
  en la auditoría: es la llave de todos los datos de la empresa.
- Sirve para: **migrar a otro servidor**, entregar los datos al cliente cuando se va, o guardar una
  copia propia fuera de Xyon.
- Se restaura con `node scripts/restore-export.js archivo.xyonbackup` en el servidor nuevo.

> ¿Por qué no un ZIP normal? El cifrado estándar de ZIP es débil y fácil de romper. El formato
> `.xyonbackup` usa AES-256-GCM: además de cifrar, detecta si alguien ha modificado el archivo.

## 4. Además

- **Antes de cada actualización** la app hace una copia de la base de datos (cifrada) por si una
  migración falla.
- **Nóminas y justificantes** van cifrados también dentro de la propia aplicación.

## 5. La llave de todo: el paquete de secretos

Las copias no sirven sin las claves del cliente (`ENCRYPTION_KEY`, `JWT_SECRET`, clave de las
copias). Se guardan en un gestor de contraseñas, **nunca** en el mismo servidor. Sin ellas los
datos son irrecuperables, también para Xyon.

## 6. ¿Qué pasa si…?

| Situación | Solución | Tiempo aproximado |
|---|---|---|
| Alguien borra algo por error | Restaurar la copia del día anterior | 1–2 h |
| Una actualización falla | Copia previa a la migración | < 1 h |
| Se estropea el servidor | Servidor nuevo + copia fuera del servidor | 2–8 h según plan |
| Ransomware | Copia fuera del servidor con *object lock* | 2–8 h |
| El cliente cambia de proveedor | Export completo cifrado | Inmediato |

## 7. Otras soluciones del mercado (y por qué esta)

| Opción | Ventaja | Por qué no (de momento) |
|---|---|---|
| pgBackRest con WAL (recuperación a cualquier minuto) | Pérdida de datos de minutos | Más complejo de operar; previsto para el plan Empresa |
| Snapshots de la máquina virtual (proveedor) | Restauración muy rápida | Depende del proveedor; útil como capa extra |
| Servidor central propio de copias | Control total | Hay que mantenerlo y protegerlo; un bucket S3 con object lock da lo mismo con menos riesgo |
| ZIP sin cifrar desde el panel | Sencillo | Expone nóminas y datos de salud; no protege frente a robo |
