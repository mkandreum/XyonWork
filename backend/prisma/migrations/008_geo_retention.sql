-- Minimización de la geolocalización (idempotente): la limpieza periódica de coordenadas
-- (latitude/longitude/accuracy → NULL) no se copia al historial; si se copiara, la ubicación
-- quedaría guardada para siempre en FichajeHistory. Cualquier otro cambio sí se registra.
CREATE OR REPLACE FUNCTION "fichaje_history"() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND ((OLD."hash" IS NOT NULL AND (NEW."hash" IS DISTINCT FROM OLD."hash" OR NEW."prevHash" IS DISTINCT FROM OLD."prevHash"))
        OR NEW."userId" IS DISTINCT FROM OLD."userId" OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt") THEN
        RAISE EXCEPTION 'Fichaje: id, empleado, alta y hash no se pueden modificar';
    END IF;
    IF TG_OP = 'UPDATE'
       AND NEW."latitude" IS NULL AND NEW."longitude" IS NULL AND NEW."accuracy" IS NULL
       AND (OLD."latitude" IS NOT NULL OR OLD."longitude" IS NOT NULL OR OLD."accuracy" IS NOT NULL)
       AND NEW."tipo" = OLD."tipo" AND NEW."timestamp" = OLD."timestamp"
       AND NEW."department" IS NOT DISTINCT FROM OLD."department"
       AND NEW."workMode" IS NOT DISTINCT FROM OLD."workMode" THEN
        RETURN NEW; -- solo se borra la ubicación: retención, no corrección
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
