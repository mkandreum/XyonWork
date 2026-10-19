-- Auto-registro sin departamento (idempotente): RRHH asigna departamento, puesto y rol.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "pendingAssignment" BOOLEAN NOT NULL DEFAULT false;
