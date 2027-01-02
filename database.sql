CREATE SCHEMA IF NOT EXISTS next;

GRANT USAGE ON SCHEMA next TO next;
ALTER DEFAULT PRIVILEGES IN SCHEMA next GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO next;
ALTER DEFAULT PRIVILEGES IN SCHEMA next GRANT USAGE, SELECT ON SEQUENCES TO next;

CREATE TABLE IF NOT EXISTS next.campus (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    enumerator text NOT NULL UNIQUE,
    description text NOT NULL,
    created_at timestamp(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS next.shift (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    enumerator text NOT NULL UNIQUE,
    description text NOT NULL,
    created_at timestamp(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS next.subject_category (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    enumerator text NOT NULL UNIQUE,
    created_at timestamp(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS next.history_components_status (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    enumerator text NOT NULL UNIQUE,
    created_at timestamp(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS next.courses (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    course_key char(36) NOT NULL UNIQUE,
    enumerator text NOT NULL UNIQUE,
    description text NOT NULL,
    created_at timestamp(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS next.tenants (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_key char(36) NOT NULL UNIQUE,
    year integer NOT NULL,
    quad integer NOT NULL,
    season text NOT NULL UNIQUE,
    created_at timestamp(3) NOT NULL DEFAULT now(),
    CONSTRAINT tenants_year_quad_unique UNIQUE (year, quad)
);

CREATE TABLE IF NOT EXISTS next.subjects (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subject_key char(36) NOT NULL UNIQUE,
    mongo_id char(24) UNIQUE,
    name text NOT NULL,
    created_at timestamp(3) NOT NULL DEFAULT now(),
    updated_at timestamp(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS next.subject_codes (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subject_id bigint NOT NULL REFERENCES next.subjects (id) ON DELETE CASCADE,
    origin_key char(36) UNIQUE,
    code char(10) NOT NULL UNIQUE,
    name text NOT NULL,
    credits integer NOT NULL,
    created_at timestamp(3) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS subject_codes_subject_id_idx ON next.subject_codes (subject_id);

CREATE TABLE IF NOT EXISTS next.teachers (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    teacher_key char(36) NOT NULL UNIQUE,
    mongo_id char(24) UNIQUE,
    origin_key char(36) UNIQUE,
    siape text UNIQUE,
    name text NOT NULL,
    created_at timestamp(3) NOT NULL DEFAULT now(),
    updated_at timestamp(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS next.teacher_aliases (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    teacher_id bigint NOT NULL REFERENCES next.teachers (id) ON DELETE CASCADE,
    alias text NOT NULL,
    created_at timestamp(3) NOT NULL DEFAULT now(),
    CONSTRAINT teacher_aliases_teacher_id_alias_unique UNIQUE (teacher_id, alias)
);

CREATE INDEX IF NOT EXISTS teacher_aliases_alias_idx ON next.teacher_aliases (alias);

CREATE TABLE IF NOT EXISTS next.histories (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    history_key char(36) NOT NULL UNIQUE,
    ra text NOT NULL,
    course_id bigint NOT NULL REFERENCES next.courses (id),
    campus_id bigint REFERENCES next.campus (id),
    shift_id bigint REFERENCES next.shift (id),
    entry_tenant_id bigint REFERENCES next.tenants (id),
    curriculum text,
    created_at timestamp(3) NOT NULL DEFAULT now(),
    updated_at timestamp(3) NOT NULL DEFAULT now(),
    CONSTRAINT histories_ra_course_id_unique UNIQUE (ra, course_id)
);

CREATE INDEX IF NOT EXISTS histories_course_id_idx ON next.histories (course_id);

CREATE TABLE IF NOT EXISTS next.history_components (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    history_id bigint NOT NULL REFERENCES next.histories (id) ON DELETE CASCADE,
    tenant_id bigint NOT NULL REFERENCES next.tenants (id),
    subject_code_id bigint REFERENCES next.subject_codes (id),
    category_id bigint REFERENCES next.subject_category (id),
    status_id bigint REFERENCES next.history_components_status (id),
    code text NOT NULL,
    name text NOT NULL,
    class text,
    credits integer NOT NULL,
    grade text,
    created_at timestamp(3) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS history_components_history_id_idx ON next.history_components (history_id);

CREATE INDEX IF NOT EXISTS history_components_subject_code_id_idx ON next.history_components (subject_code_id);

CREATE TABLE IF NOT EXISTS next.history_component_teachers (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    history_component_id bigint NOT NULL REFERENCES next.history_components (id) ON DELETE CASCADE,
    teacher_id bigint NOT NULL REFERENCES next.teachers (id),
    created_at timestamp(3) NOT NULL DEFAULT now(),
    CONSTRAINT history_component_teachers_component_teacher_unique UNIQUE (history_component_id, teacher_id)
);

CREATE INDEX IF NOT EXISTS history_component_teachers_teacher_id_idx ON next.history_component_teachers (teacher_id);

CREATE TABLE IF NOT EXISTS next.history_coefficients (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    history_id bigint NOT NULL REFERENCES next.histories (id) ON DELETE CASCADE,
    tenant_id bigint NOT NULL REFERENCES next.tenants (id),
    cr double precision NOT NULL,
    ca double precision NOT NULL,
    cp double precision,
    quad_cr double precision NOT NULL,
    quad_ca double precision NOT NULL,
    approved_percentage double precision NOT NULL,
    accumulated_credits integer NOT NULL,
    quad_credits integer NOT NULL,
    created_at timestamp(3) NOT NULL DEFAULT now(),
    updated_at timestamp(3) NOT NULL DEFAULT now(),
    CONSTRAINT history_coefficients_history_id_tenant_id_unique UNIQUE (history_id, tenant_id)
);

CREATE INDEX IF NOT EXISTS history_coefficients_tenant_id_idx ON next.history_coefficients (tenant_id);

INSERT INTO next.campus (enumerator, description) VALUES
    ('sa', 'Santo André'), ('sbc', 'São Bernardo do Campo')
ON CONFLICT (enumerator) DO NOTHING;

INSERT INTO next.shift (enumerator, description) VALUES
    ('morning', 'Matutino'), ('night', 'Noturno')
ON CONFLICT (enumerator) DO NOTHING;

INSERT INTO next.subject_category (enumerator) VALUES
    ('mandatory'), ('limited'), ('free')
ON CONFLICT (enumerator) DO NOTHING;

INSERT INTO next.history_components_status (enumerator) VALUES
    ('APR'), ('APRN'), ('CUMP'), ('DISP'), ('INCORP'), ('MATR'), ('REP'), ('REPF'), ('REPMF'), ('REPN'), ('TRANC'), ('TRANS')
ON CONFLICT (enumerator) DO NOTHING;
