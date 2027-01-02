import { defineRelations } from 'drizzle-orm';

import * as nextSchema from './next.js';

export const relations = defineRelations(nextSchema, (r) => ({
  subjects: { codes: r.many.subjectCodes() },
  subjectCodes: {
    subject: r.one.subjects({
      from: r.subjectCodes.subject_id,
      to: r.subjects.id,
    }),
  },
  teachers: { aliases: r.many.teacherAliases() },
  teacherAliases: {
    teacher: r.one.teachers({
      from: r.teacherAliases.teacher_id,
      to: r.teachers.id,
    }),
  },
  histories: {
    course: r.one.courses({ from: r.histories.course_id, to: r.courses.id }),
    campus: r.one.campus({ from: r.histories.campus_id, to: r.campus.id }),
    shift: r.one.shift({ from: r.histories.shift_id, to: r.shift.id }),
    entryTenant: r.one.tenants({
      from: r.histories.entry_tenant_id,
      to: r.tenants.id,
    }),
    components: r.many.historyComponents(),
    coefficients: r.many.historyCoefficients(),
  },
  historyComponents: {
    history: r.one.histories({
      from: r.historyComponents.history_id,
      to: r.histories.id,
    }),
    tenant: r.one.tenants({
      from: r.historyComponents.tenant_id,
      to: r.tenants.id,
    }),
    subjectCode: r.one.subjectCodes({
      from: r.historyComponents.subject_code_id,
      to: r.subjectCodes.id,
    }),
    category: r.one.subjectCategory({
      from: r.historyComponents.category_id,
      to: r.subjectCategory.id,
    }),
    status: r.one.historyComponentsStatus({
      from: r.historyComponents.status_id,
      to: r.historyComponentsStatus.id,
    }),
    teachers: r.many.historyComponentTeachers(),
  },
  historyComponentTeachers: {
    component: r.one.historyComponents({
      from: r.historyComponentTeachers.history_component_id,
      to: r.historyComponents.id,
    }),
    teacher: r.one.teachers({
      from: r.historyComponentTeachers.teacher_id,
      to: r.teachers.id,
    }),
  },
  historyCoefficients: {
    history: r.one.histories({
      from: r.historyCoefficients.history_id,
      to: r.histories.id,
    }),
    tenant: r.one.tenants({
      from: r.historyCoefficients.tenant_id,
      to: r.tenants.id,
    }),
  },
}));
