CREATE TABLE users (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name varchar(100) NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
    email varchar(254) NOT NULL UNIQUE,
    password_hash varchar(255) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE readings (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reading_date date NOT NULL,
    slot text NOT NULL CHECK (slot IN (
        'morning', 'after_breakfast', 'after_lunch', 'after_dinner'
    )),
    value smallint NOT NULL CHECK (value BETWEEN 40 AND 600),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, reading_date, slot)
);

CREATE INDEX readings_user_date_id_idx
    ON readings (user_id, reading_date DESC, id DESC);

CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = statement_timestamp();
    RETURN NEW;
END;
$$;

CREATE TRIGGER users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER readings_updated_at
BEFORE UPDATE ON readings
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
