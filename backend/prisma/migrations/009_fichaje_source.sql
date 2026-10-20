-- Origen del fichaje (idempotente): WEB, APP, APP_OFFLINE (sin conexión, hora del dispositivo) o MANUAL.
ALTER TABLE "Fichaje" ADD COLUMN IF NOT EXISTS "source" TEXT;
