-- Registro de jornada: trazabilidad e integridad (idempotente). ADR-016.
--
-- 1. FichajeHistory: copia append-only de cada fichaje ANTES de modificarse o borrarse, con quién
--    y por qué (la app lo indica con set_config('xyon.actor'/'xyon.reason', ..., true)).
-- 2. Cadena de hashes por empleado: cada fichaje guarda el hash del anterior. Un borrado sin rastro
--    deja un hueco detectable (GET /api/admin/fichajes/integrity).

ALTER TABLE "Fichaje" ADD COLUMN IF NOT EXISTS "prevHash" TEXT;
ALTER TABLE "Fichaje" ADD COLUMN IF NOT EXISTS "hash" TEXT;

CREATE TABLE IF NOT EXISTS "FichajeHistory" (
    "id" TEXT NOT NULL,
    "fichajeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "oldData" JSONB NOT NULL,
    "newData" JSONB,
    "actorId" TEXT,
    "reason" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FichajeHistory_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "FichajeHistory_fichajeId_idx" ON "FichajeHistory"("fichajeId");
CREATE INDEX IF NOT EXISTS "FichajeHistory_userId_changedAt_idx" ON "FichajeHistory"("userId", "changedAt");

-- Append-only genérico (el historial no se puede tocar; solo purga explícita por retención)
CREATE OR REPLACE FUNCTION "append_only_guard"() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' AND current_setting('xyon.audit_purge', true) = 'on' THEN
        RETURN OLD;
    END IF;
    RAISE EXCEPTION '% es append-only (% no permitido)', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "FichajeHistory_append_only" ON "FichajeHistory";
CREATE TRIGGER "FichajeHistory_append_only"
    BEFORE UPDATE OR DELETE ON "FichajeHistory"
    FOR EACH ROW EXECUTE FUNCTION "append_only_guard"();
DROP TRIGGER IF EXISTS "FichajeHistory_no_truncate" ON "FichajeHistory";
CREATE TRIGGER "FichajeHistory_no_truncate"
    BEFORE TRUNCATE ON "FichajeHistory"
    FOR EACH STATEMENT EXECUTE FUNCTION "append_only_guard"();

-- Hash de un fichaje: datos que no cambian (id, empleado, tipo, alta) + hash anterior.
-- La hora se puede corregir de forma trazable (queda en FichajeHistory), por eso no entra en el hash.
CREATE OR REPLACE FUNCTION "fichaje_hash"(prev TEXT, fid TEXT, uid TEXT, tipo TEXT, created TIMESTAMP) RETURNS TEXT AS $$
    SELECT encode(sha256(convert_to(
        coalesce(prev, '') || '|' || fid || '|' || uid || '|' || tipo || '|' ||
        (floor(extract(epoch FROM created) * 1000))::bigint::text,
    'UTF8')), 'hex');
$$ LANGUAGE sql IMMUTABLE;

-- Encadenar los fichajes existentes (una vez; los nuevos los encadena el trigger)
DO $$
DECLARE
    r RECORD;
    last_user TEXT := NULL;
    prev TEXT := NULL;
BEGIN
    FOR r IN SELECT "id", "userId", "tipo"::text AS tipo, "createdAt" FROM "Fichaje" WHERE "hash" IS NULL ORDER BY "userId", "createdAt", "id" LOOP
        IF last_user IS DISTINCT FROM r."userId" THEN
            SELECT "hash" INTO prev FROM "Fichaje"
             WHERE "userId" = r."userId" AND "hash" IS NOT NULL
             ORDER BY "createdAt" DESC, "id" DESC LIMIT 1;
            last_user := r."userId";
        END IF;
        UPDATE "Fichaje" SET "prevHash" = prev, "hash" = "fichaje_hash"(prev, r."id", r."userId", r.tipo, r."createdAt") WHERE "id" = r."id";
        prev := "fichaje_hash"(prev, r."id", r."userId", r.tipo, r."createdAt");
    END LOOP;
END $$;

CREATE OR REPLACE FUNCTION "fichaje_chain"() RETURNS trigger AS $$
DECLARE
    prev TEXT;
BEGIN
    -- Un fichaje a la vez por empleado: la cadena no se bifurca con peticiones simultáneas
    PERFORM pg_advisory_xact_lock(hashtext('fichaje:' || NEW."userId"));
    SELECT "hash" INTO prev FROM "Fichaje"
     WHERE "userId" = NEW."userId" AND "hash" IS NOT NULL
     ORDER BY "createdAt" DESC, "id" DESC LIMIT 1;
    NEW."prevHash" := prev;
    NEW."hash" := "fichaje_hash"(prev, NEW."id", NEW."userId", NEW."tipo"::text, NEW."createdAt");
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "Fichaje_chain" ON "Fichaje";
CREATE TRIGGER "Fichaje_chain"
    BEFORE INSERT ON "Fichaje"
    FOR EACH ROW EXECUTE FUNCTION "fichaje_chain"();

CREATE OR REPLACE FUNCTION "fichaje_history"() RETURNS trigger AS $$
BEGIN
    -- Los campos de la cadena no se pueden reescribir
    IF TG_OP = 'UPDATE' AND ((OLD."hash" IS NOT NULL AND (NEW."hash" IS DISTINCT FROM OLD."hash" OR NEW."prevHash" IS DISTINCT FROM OLD."prevHash"))
        OR NEW."userId" IS DISTINCT FROM OLD."userId" OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt") THEN
        RAISE EXCEPTION 'Fichaje: id, empleado, alta y hash no se pueden modificar';
    END IF;
    INSERT INTO "FichajeHistory" ("id", "fichajeId", "userId", "operation", "oldData", "newData", "actorId", "reason")
    VALUES (
        gen_random_uuid()::text, OLD."id", OLD."userId", TG_OP, to_jsonb(OLD),
        CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(NEW) ELSE NULL END,
        nullif(current_setting('xyon.actor', true), ''),
        nullif(current_setting('xyon.reason', true), '')
    );
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "Fichaje_history" ON "Fichaje";
CREATE TRIGGER "Fichaje_history"
    BEFORE UPDATE OR DELETE ON "Fichaje"
    FOR EACH ROW EXECUTE FUNCTION "fichaje_history"();
