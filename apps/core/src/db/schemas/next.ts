import {
  bigint,
  char,
  doublePrecision,
  index,
  integer,
  pgSchema,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

export const nextSchema = pgSchema('next');

export const campus = nextSchema.table('campus', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  enumerator: text('enumerator').notNull().unique().$type<'sa' | 'sbc'>(),
  description: text('description').notNull(),
  created_at: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
});

export const shift = nextSchema.table('shift', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  enumerator: text('enumerator')
    .notNull()
    .unique()
    .$type<'morning' | 'night'>(),
  description: text('description').notNull(),
  created_at: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
});

export const subjectCategory = nextSchema.table('subject_category', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  enumerator: text('enumerator')
    .notNull()
    .unique()
    .$type<'mandatory' | 'limited' | 'free'>(),
  created_at: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
});

export const historyComponentsStatus = nextSchema.table(
  'history_components_status',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    enumerator: text('enumerator')
      .notNull()
      .unique()
      .$type<
        | 'APR'
        | 'APRN'
        | 'CUMP'
        | 'DISP'
        | 'INCORP'
        | 'MATR'
        | 'REP'
        | 'REPF'
        | 'REPMF'
        | 'REPN'
        | 'TRANC'
        | 'TRANS'
      >(),
    created_at: timestamp('created_at', { precision: 3 })
      .notNull()
      .defaultNow(),
  }
);

export const courses = nextSchema.table('courses', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  course_key: char('course_key', { length: 36 }).notNull().unique(),
  enumerator: text('enumerator').notNull().unique(),
  description: text('description').notNull(),
  created_at: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
});

export const tenants = nextSchema.table(
  'tenants',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    tenant_key: char('tenant_key', { length: 36 }).notNull().unique(),
    year: integer('year').notNull(),
    quad: integer('quad').notNull(),
    season: text('season').notNull().unique(),
    created_at: timestamp('created_at', { precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (table) => [unique('tenants_year_quad_unique').on(table.year, table.quad)]
);

export const subjects = nextSchema.table('subjects', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  subject_key: char('subject_key', { length: 36 }).notNull().unique(),
  // Links to documents still in MongoDB. Dropped when the last of them migrates.
  mongo_id: char('mongo_id', { length: 24 }).unique(),
  name: text('name').notNull(),
  created_at: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { precision: 3 }).notNull().defaultNow(),
});

export const subjectCodes = nextSchema.table(
  'subject_codes',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    subject_id: bigint('subject_id', { mode: 'number' })
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    // The parser's `subjectKey`. Empty for codes the parser doesn't have.
    origin_key: char('origin_key', { length: 36 }).unique(),
    // The full code, like ESHR007-14: a new name or workload gets a new code.
    code: char('code', { length: 10 }).notNull().unique(),
    name: text('name').notNull(),
    credits: integer('credits').notNull(),
    created_at: timestamp('created_at', { precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('subject_codes_subject_id_idx').on(table.subject_id)]
);

export const teachers = nextSchema.table('teachers', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  teacher_key: char('teacher_key', { length: 36 }).notNull().unique(),
  // Links to documents still in MongoDB. Dropped when the last of them migrates.
  mongo_id: char('mongo_id', { length: 24 }).unique(),
  // The parser's `teacherKey`. Empty for teachers the parser doesn't have.
  origin_key: char('origin_key', { length: 36 }).unique(),
  siape: text('siape').unique(),
  name: text('name').notNull(),
  created_at: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { precision: 3 }).notNull().defaultNow(),
});

export const teacherAliases = nextSchema.table(
  'teacher_aliases',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    teacher_id: bigint('teacher_id', { mode: 'number' })
      .notNull()
      .references(() => teachers.id, { onDelete: 'cascade' }),
    alias: text('alias').notNull(),
    created_at: timestamp('created_at', { precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('teacher_aliases_teacher_id_alias_unique').on(
      table.teacher_id,
      table.alias
    ),
    index('teacher_aliases_alias_idx').on(table.alias),
  ]
);

export const histories = nextSchema.table(
  'histories',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    history_key: char('history_key', { length: 36 }).notNull().unique(),
    ra: text('ra').notNull(),
    course_id: bigint('course_id', { mode: 'number' })
      .notNull()
      .references(() => courses.id),
    campus_id: bigint('campus_id', { mode: 'number' }).references(
      () => campus.id
    ),
    shift_id: bigint('shift_id', { mode: 'number' }).references(() => shift.id),
    entry_tenant_id: bigint('entry_tenant_id', { mode: 'number' }).references(
      () => tenants.id
    ),
    curriculum: text('curriculum'),
    created_at: timestamp('created_at', { precision: 3 })
      .notNull()
      .defaultNow(),
    updated_at: timestamp('updated_at', { precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('histories_ra_course_id_unique').on(table.ra, table.course_id),
    index('histories_course_id_idx').on(table.course_id),
  ]
);

export const historyComponents = nextSchema.table(
  'history_components',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    history_id: bigint('history_id', { mode: 'number' })
      .notNull()
      .references(() => histories.id, { onDelete: 'cascade' }),
    tenant_id: bigint('tenant_id', { mode: 'number' })
      .notNull()
      .references(() => tenants.id),
    // Empty for credits from other institutions and complementary activities.
    subject_code_id: bigint('subject_code_id', { mode: 'number' }).references(
      () => subjectCodes.id
    ),
    category_id: bigint('category_id', { mode: 'number' }).references(
      () => subjectCategory.id
    ),
    status_id: bigint('status_id', { mode: 'number' }).references(
      () => historyComponentsStatus.id
    ),
    code: text('code').notNull(),
    name: text('name').notNull(),
    class: text('class'),
    credits: integer('credits').notNull(),
    grade: text('grade'),
    created_at: timestamp('created_at', { precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('history_components_history_id_idx').on(table.history_id),
    index('history_components_subject_code_id_idx').on(table.subject_code_id),
  ]
);

export const historyComponentTeachers = nextSchema.table(
  'history_component_teachers',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    history_component_id: bigint('history_component_id', { mode: 'number' })
      .notNull()
      .references(() => historyComponents.id, { onDelete: 'cascade' }),
    teacher_id: bigint('teacher_id', { mode: 'number' })
      .notNull()
      .references(() => teachers.id),
    created_at: timestamp('created_at', { precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('history_component_teachers_component_teacher_unique').on(
      table.history_component_id,
      table.teacher_id
    ),
    index('history_component_teachers_teacher_id_idx').on(table.teacher_id),
  ]
);

export const historyCoefficients = nextSchema.table(
  'history_coefficients',
  {
    id: bigint('id', { mode: 'number' })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    history_id: bigint('history_id', { mode: 'number' })
      .notNull()
      .references(() => histories.id, { onDelete: 'cascade' }),
    tenant_id: bigint('tenant_id', { mode: 'number' })
      .notNull()
      .references(() => tenants.id),
    cr: doublePrecision('cr').notNull(),
    ca: doublePrecision('ca').notNull(),
    cp: doublePrecision('cp'),
    quad_cr: doublePrecision('quad_cr').notNull(),
    quad_ca: doublePrecision('quad_ca').notNull(),
    approved_percentage: doublePrecision('approved_percentage').notNull(),
    accumulated_credits: integer('accumulated_credits').notNull(),
    quad_credits: integer('quad_credits').notNull(),
    created_at: timestamp('created_at', { precision: 3 })
      .notNull()
      .defaultNow(),
    updated_at: timestamp('updated_at', { precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('history_coefficients_history_id_tenant_id_unique').on(
      table.history_id,
      table.tenant_id
    ),
    index('history_coefficients_tenant_id_idx').on(table.tenant_id),
  ]
);
