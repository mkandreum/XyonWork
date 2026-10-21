-- Solicitud "añadir día olvidado": no cuelga de un fichaje existente y lleva la hora de salida (idempotente).
ALTER TABLE "FichajeAdjustment" ALTER COLUMN "fichajeId" DROP NOT NULL;
ALTER TABLE "FichajeAdjustment" ADD COLUMN IF NOT EXISTS "requestedExitTimestamp" TIMESTAMP(3);
