-- Modalidad de trabajo al fichar (idempotente): OFFICE (oficina) o REMOTE (teletrabajo).
ALTER TABLE "Fichaje" ADD COLUMN IF NOT EXISTS "workMode" TEXT;
