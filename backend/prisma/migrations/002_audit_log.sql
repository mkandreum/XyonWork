-- Registro de auditoria append-only (idempotente).
-- Sustituye al almacenamiento temporal en "GlobalSettings" (claves audit_*), que era mutable,
-- se mezclaba con la configuracion y se devolvia entero en GET /api/admin/settings.

CREATE TABLE IF NOT EXISTS "AuditLog" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT,
    "ip" TEXT,
    "metadata" JSONB,
    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
CREATE INDEX IF NOT EXISTS "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- Append-only: UPDATE siempre prohibido; DELETE solo dentro de una transaccion que active
-- explicitamente la purga por retencion (SELECT set_config('xyon.audit_purge', 'on', true)).
CREATE OR REPLACE FUNCTION "audit_log_guard"() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' AND current_setting('xyon.audit_purge', true) = 'on' THEN
        RETURN OLD;
    END IF;
    RAISE EXCEPTION 'AuditLog es append-only (% no permitido)', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "AuditLog_append_only" ON "AuditLog";
CREATE TRIGGER "AuditLog_append_only"
    BEFORE UPDATE OR DELETE ON "AuditLog"
    FOR EACH ROW EXECUTE FUNCTION "audit_log_guard"();

-- TRUNCATE no dispara triggers de fila: se bloquea aparte.
DROP TRIGGER IF EXISTS "AuditLog_no_truncate" ON "AuditLog";
CREATE TRIGGER "AuditLog_no_truncate"
    BEFORE TRUNCATE ON "AuditLog"
    FOR EACH STATEMENT EXECUTE FUNCTION "audit_log_guard"();

-- Traslado de los registros antiguos de GlobalSettings. Fila a fila para que un JSON
-- corrupto no aborte la migracion; el id conserva la clave original (re-ejecutable).
-- GlobalSettings no tiene "createdAt": los registros audit_* nunca se actualizaban, asi que
-- "updatedAt" es su fecha de creacion.
DO $$
DECLARE
    r RECORD;
    j JSONB;
BEGIN
    FOR r IN SELECT "key", "value", "updatedAt" FROM "GlobalSettings" WHERE "key" LIKE 'audit\_%' LOOP
        BEGIN
            j := r."value"::jsonb;
            INSERT INTO "AuditLog" ("id", "createdAt", "actorId", "action", "resourceType", "resourceId", "ip", "metadata")
            VALUES (
                r."key",
                r."updatedAt",
                j->>'userId',
                COALESCE(j->>'action', 'UNKNOWN'),
                COALESCE(j->>'resourceType', 'UNKNOWN'),
                j->>'resourceId',
                j->'metadata'->>'ip',
                j->'metadata'
            )
            ON CONFLICT ("id") DO NOTHING;
        EXCEPTION WHEN others THEN
            RAISE WARNING 'audit: registro % no migrado (%)', r."key", SQLERRM;
            CONTINUE;
        END;
        DELETE FROM "GlobalSettings" WHERE "key" = r."key";
    END LOOP;
END $$;
