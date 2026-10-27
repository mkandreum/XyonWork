-- Limitación del plazo de conservación (art. 5.1.e RGPD): la IP y el navegador de los registros
-- de auditoría se borran pasado AUDIT_IP_RETENTION_MONTHS (12 por defecto); el evento (quién, qué,
-- cuándo) se conserva. El registro sigue siendo append-only: la única modificación permitida es
-- anonimizar, dentro de una transacción que lo active con
--   SELECT set_config('xyon.audit_anonymize', 'on', true)
-- y sin tocar ninguna otra columna.
CREATE OR REPLACE FUNCTION "audit_log_guard"() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' AND current_setting('xyon.audit_purge', true) = 'on' THEN
        RETURN OLD;
    END IF;
    IF TG_OP = 'UPDATE' AND current_setting('xyon.audit_anonymize', true) = 'on'
       AND NEW."id" = OLD."id"
       AND NEW."createdAt" = OLD."createdAt"
       AND NEW."actorId" IS NOT DISTINCT FROM OLD."actorId"
       AND NEW."action" = OLD."action"
       AND NEW."resourceType" = OLD."resourceType"
       AND NEW."resourceId" IS NOT DISTINCT FROM OLD."resourceId"
       AND NEW."ip" IS NULL
       AND NEW."metadata" IS NOT DISTINCT FROM (OLD."metadata" - 'ip' - 'userAgent') THEN
        RETURN NEW;
    END IF;
    RAISE EXCEPTION 'AuditLog es append-only (% no permitido)', TG_OP;
END;
$$ LANGUAGE plpgsql;
