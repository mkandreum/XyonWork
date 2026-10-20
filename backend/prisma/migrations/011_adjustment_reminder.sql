-- Recordatorio al responsable (idempotente): cuándo avisó el empleado por última vez de una
-- solicitud de ajuste pendiente. Sirve para limitar los avisos (uno cada 12 h por solicitud).
ALTER TABLE "FichajeAdjustment" ADD COLUMN IF NOT EXISTS "lastReminderAt" TIMESTAMP(3);
