-- Tipo de solicitud de ajuste (idempotente): EDIT = corregir la hora de un fichaje existente,
-- ADD_EXIT = añadir la salida olvidada de una entrada abierta.
ALTER TABLE "FichajeAdjustment" ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'EDIT';
