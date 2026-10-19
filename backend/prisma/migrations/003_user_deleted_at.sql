-- Baja de usuario sin borrado fisico (idempotente).
-- Los fichajes, nominas y solicitudes deben conservarse durante su plazo legal
-- (registro de jornada: 4 anos), asi que "eliminar" pasa a ser bloquear + borrar datos opcionales.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

-- Avatares generados por ui-avatars.com: enviaban el nombre del empleado a un tercero.
-- Sin URL, la interfaz muestra las iniciales.
UPDATE "User" SET "avatarUrl" = NULL WHERE "avatarUrl" LIKE 'https://ui-avatars.com%';
