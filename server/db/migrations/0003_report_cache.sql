ALTER TABLE users
    ADD COLUMN report_version uuid NOT NULL DEFAULT gen_random_uuid();

CREATE FUNCTION update_report_version() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE users
    SET report_version = gen_random_uuid()
    WHERE id IN (OLD.user_id, NEW.user_id);

    RETURN NULL;
END;
$$;

CREATE TRIGGER readings_report_version
AFTER INSERT OR UPDATE OR DELETE ON readings
FOR EACH ROW EXECUTE FUNCTION update_report_version();
