import { z } from 'zod';

import { pageableReturnSchema } from './utils.ts';

export const conceptSchema = z.enum(['A', 'B', 'C', 'D', 'F', 'O', 'I', 'E']);
export type Concept = z.infer<typeof conceptSchema>;

export const oauthSchema = z.object({
  email: z.string(),
  emailFacebook: z.string().optional(),
  emailGoogle: z.string().optional(),
  facebook: z.string().optional(),
  google: z.string().optional(),
  picture: z.string().optional(),
});
export type OAuth = z.infer<typeof oauthSchema>;

export const deviceSchema = z.object({
  _id: z.string(),
  deviceId: z.string(),
  phone: z.string(),
  token: z.string(),
});
export type Device = z.infer<typeof deviceSchema>;

export const userSchema = z.object({
  _id: z.string(),
  confirmed: z.boolean(),
  createdAt: z.string(),
  devices: z.array(deviceSchema),
  email: z.string().optional(),
  iat: z.number(),
  isSynced: z.boolean(),
  oauth: oauthSchema,
  permissions: z.array(z.string()),
  ra: z.number(),
});
export type User = z.infer<typeof userSchema>;

export const userConfirmResponseSchema = z.object({
  token: z.string(),
});
export type UserConfirmResponse = z.infer<typeof userConfirmResponseSchema>;

export const signUpResponseSchema = z.object({
  maskedEmail: z.string().optional(),
  token: z.string().optional(),
});
export type SignUpResponse = z.infer<typeof signUpResponseSchema>;

export const whatsappTokenResponseSchema = z.object({
  token: z.string(),
});
export type WhatsappTokenResponse = z.infer<typeof whatsappTokenResponseSchema>;

export const enrollmentTeacherCommentSchema = z.object({
  _id: z.string(),
  comment: z.string(),
});
export type EnrollmentTeacherComment = z.infer<
  typeof enrollmentTeacherCommentSchema
>;

export const enrollmentTeacherSchema = z.object({
  _id: z.string(),
  comment: enrollmentTeacherCommentSchema.optional(),
  name: z.string(),
});
export type EnrollmentTeacher = z.infer<typeof enrollmentTeacherSchema>;

export const subjectSchema = z.object({
  __v: z.number(),
  _id: z.string(),
  createdAt: z.string(),
  creditos: z.number().optional(),
  name: z.string(),
  search: z.string(),
  updatedAt: z.string(),
});
export type Subject = z.infer<typeof subjectSchema>;

export const enrollmentSubjectSchema = z.object({
  _id: z.string(),
  creditos: z.number().nullish(),
  name: z.string(),
});
export type EnrollmentSubject = z.infer<typeof enrollmentSubjectSchema>;

export const enrollmentSchema = z.object({
  _id: z.string(),
  ca_acumulado: z.number().nullish(),
  comments: z.array(z.string()).optional(),
  conceito: conceptSchema.nullable(),
  cp_acumulado: z.number().nullish(),
  cr_acumulado: z.number().nullish(),
  creditos: z.number().nullable(),
  disciplina: z.string(),
  identifier: z.string().nullish(),
  pratica: enrollmentTeacherSchema.nullable().optional(),
  quad: z.number(),
  season: z.string().nullish(),
  subject: enrollmentSubjectSchema.nullable(),
  teoria: enrollmentTeacherSchema.nullable().optional(),
  uf_cod_turma: z.string().nullish(),
  updatedAt: z.string(),
  year: z.number(),
});
export type Enrollment = z.infer<typeof enrollmentSchema>;

export const commentSchema = z.object({
  _id: z.string(),
  comment: z.string(),
  createdAt: z.string(),
  enrollment: z.object({
    conceito: conceptSchema.nullable(),
    quad: z.number(),
    season: z.string().nullable().optional(),
    year: z.number(),
  }),
  myReactions: z.object({
    like: z.boolean(),
    recommendation: z.boolean(),
  }),
  reactionsCount: z.object({
    like: z.number(),
    recommendation: z.number(),
  }),
  subject: z.object({
    name: z.string(),
  }),
});
export type Comment = z.infer<typeof commentSchema>;

export const getCommentResponseSchema = z.object({
  data: z.array(commentSchema),
  total: z.number(),
});
export type GetCommentResponse = z.infer<typeof getCommentResponseSchema>;

export const createCommentRequestSchema = z.object({
  comment: z.string(),
  enrollment: z.string(),
  type: z.string(),
});
export type CreateCommentRequest = z.infer<typeof createCommentRequestSchema>;

export const updateCommentRequestSchema = z.object({
  comment: z.string(),
  id: z.string(),
});
export type UpdateCommentRequest = z.infer<typeof updateCommentRequestSchema>;

export const reactionKindSchema = z.enum(['like', 'recommendation', 'star']);
export type ReactionKind = z.infer<typeof reactionKindSchema>;

export const searchTeacherItemSchema = z.object({
  _id: z.string(),
  name: z.string(),
});
export type SearchTeacherItem = z.infer<typeof searchTeacherItemSchema>;

export const searchSubjectItemSchema = z.object({
  _id: z.string(),
  name: z.string(),
});
export type SearchSubjectItem = z.infer<typeof searchSubjectItemSchema>;

export const searchComponentItemSchema = z.object({
  campus: z.enum(['sa', 'sbc']).optional(),
  codigo: z.string(),
  groupURL: z.string().nullable(),
  pratica: z.string().nullable(),
  season: z.string(),
  subject: z.string(),
  teoria: z.string().nullable(),
  turma: z.string().optional(),
  turno: z.string().optional(),
  uf_cod_turma: z.string(),
});
export type SearchComponentItem = z.infer<typeof searchComponentItemSchema>;

export const searchCourseItemSchema = z.object({
  componentKeys: z.array(z.string()),
  id: z.number(),
  name: z.string(),
  ufComponentCodes: z.array(z.string()),
  ufabcCourseIdentifier: z.number(),
});
export type SearchCourseItem = z.infer<typeof searchCourseItemSchema>;

export const conceptDataSchema = z.object({
  conceito: conceptSchema,
  count: z.number(),
  cr_medio: z.number().nullable().optional(),
  eadCount: z.number().nullable().optional(),
});
export type ConceptData = z.infer<typeof conceptDataSchema>;

export const subjectConceptDataSchema = z.object({
  conceito: conceptSchema,
  count: z.number(),
});

export const teacherReviewSubjectSchema = z.object({
  _id: z.object({
    _id: z.string(),
    name: z.string(),
  }),
  count: z.number(),
  distribution: z.array(conceptDataSchema),
  eadCount: z.number(),
});
export type TeacherReviewSubject = z.infer<typeof teacherReviewSubjectSchema>;

export const teacherReviewSchema = z.object({
  general: z.object({
    count: z.number(),
    distribution: z.array(conceptDataSchema),
    eadCount: z.number(),
  }),
  specific: z.array(teacherReviewSubjectSchema),
  teacher: z.object({
    name: z.string(),
  }),
});
export type TeacherReview = z.infer<typeof teacherReviewSchema>;

export const searchTeacherSchema = z.object({
  data: z.array(searchTeacherItemSchema),
});
export type SearchTeacher = z.infer<typeof searchTeacherSchema>;

export const subjectSpecificSchema = z.object({
  _id: z.object({ mainTeacher: z.string().nullable() }),
  count: z.number(),
  cr_professor: z.union([z.number(), z.string()]),
  distribution: z.array(subjectConceptDataSchema),
  teacher: z
    .object({
      _id: z.string(),
      name: z.string(),
    })
    .nullable(),
});
export type SubjectSpecific = z.infer<typeof subjectSpecificSchema>;

export const subjectInfoSchema = z.object({
  general: z.object({
    count: z.number(),
    distribution: z.array(subjectConceptDataSchema),
  }),
  specific: z.array(subjectSpecificSchema),
  subject: z.object({
    name: z.string(),
  }),
});
export type SubjectInfo = z.infer<typeof subjectInfoSchema>;

export const searchSubjectSchema = z.object({
  data: z.array(searchSubjectItemSchema),
});
export type SearchSubject = z.infer<typeof searchSubjectSchema>;

export const statsClassSchema = z.object({
  deficit: z.number(),
  disciplina: z.string(),
  ratio: z.number(),
  requisicoes: z.number(),
  turma: z.string(),
  turno: z.enum(['diurno', 'noturno']),
  vagas: z.number(),
});
export type StatsClass = z.infer<typeof statsClassSchema>;

export const statsClassesSchema = pageableReturnSchema(statsClassSchema);
export type StatsClasses = z.infer<typeof statsClassesSchema>;

export const statsCourseSchema = z.object({
  _id: z.number(),
  deficit: z.number(),
  ratio: z.number(),
  requisicoes: z.number(),
  vagas: z.number(),
});
export type StatsCourse = z.infer<typeof statsCourseSchema>;

export const statsCoursesSchema = pageableReturnSchema(statsCourseSchema);
export type StatsCourses = z.infer<typeof statsCoursesSchema>;

export const statsSubjectSchema = z.object({
  deficit: z.number(),
  disciplina: z.string(),
  ratio: z.number(),
  requisicoes: z.number(),
  vagas: z.number(),
});
export type StatsSubject = z.infer<typeof statsSubjectSchema>;

export const statsSubjectsSchema = pageableReturnSchema(statsSubjectSchema);
export type StatsSubjects = z.infer<typeof statsSubjectsSchema>;

export const courseNameSchema = z.object({
  curso_id: z.number(),
  name: z.string(),
});
export type CourseName = z.infer<typeof courseNameSchema>;

export const statsUsageSchema = z.object({
  comments: z.number(),
  currentAlunos: z.number(),
  enrollments: z.number(),
  subjects: z.number(),
  teachers: z.number(),
  totalAlunos: z.number(),
  users: z.number(),
});
export type StatsUsage = z.infer<typeof statsUsageSchema>;

export const statsOverviewSchema = z.object({
  deficit: z.number(),
});
export type StatsOverview = z.infer<typeof statsOverviewSchema>;

const termCoefficientsSchema = z.object({
  accumulated_credits: z.number(),
  ca_acumulado: z.number(),
  ca_quad: z.number(),
  cp_acumulado: z.number().nullish(),
  cr_acumulado: z.number(),
  cr_quad: z.number(),
  percentage_approved: z.number(),
  period_credits: z.number(),
});

export const quadInformationSchema = termCoefficientsSchema.extend({
  quad: z.number(),
  season: z.string(),
  year: z.number(),
});
export type QuadInformation = z.infer<typeof quadInformationSchema>;

export const coefficientDistributionTypeSchema = z.enum(['cr', 'ca', 'cp']);
export type CoefficientDistributionType = z.infer<
  typeof coefficientDistributionTypeSchema
>;

export const coefficientDistributionDataSchema = z.object({
  _id: z.string(),
  total: z.number(),
});
export type CoefficientDistributionData = z.infer<
  typeof coefficientDistributionDataSchema
>;

export const courseInformationSchema = z.object({
  coefficients: z.record(
    z.string(),
    z.record(z.string(), termCoefficientsSchema)
  ),
  curso: z.string(),
  entryPeriod: z.string().nullish(),
  grade: z.string(),
  shift: z.string().nullish(),
});
export type CourseInformation = z.infer<typeof courseInformationSchema>;

export const historiesGraduationsSchema = z.object({
  docs: z.array(courseInformationSchema),
});
export type HistoriesGraduations = z.infer<typeof historiesGraduationsSchema>;

export const matriculaStudentSchema = z.object({
  graduations: z.array(
    z.object({
      affinity: z.number(),
      ca: z.number(),
      courseId: z.number(),
      cp: z.number(),
      cr: z.number(),
      name: z.string(),
      shift: z.enum(['Noturno', 'Matutino']),
    })
  ),
  login: z.string(),
  ra: z.number(),
  studentId: z.number(),
  updatedAt: z.string(),
});
export type MatriculaStudent = z.infer<typeof matriculaStudentSchema>;

export const updatedStudentSchema = z.object({
  components: z.array(
    z.object({
      conceito: z.string().nullable(),
      disciplina: z.string(),
    })
  ),
  studentId: z.number(),
});
export type UpdatedStudent = z.infer<typeof updatedStudentSchema>;

export const componentSchema = z.object({
  disciplina_id: z.number(),
  pratica: z.string().nullable(),
  praticaId: z.string().nullable(),
  subjectId: z.string(),
  teoria: z.string().nullable(),
  teoriaId: z.string().nullable(),
});
export type Component = z.infer<typeof componentSchema>;

export const componentRequestsSchema = z.object({
  disciplina_id: z.number(),
  isEnrolled: z.boolean(),
  requisicoes: z.number(),
});
export type ComponentRequests = z.infer<typeof componentRequestsSchema>;

export const componentKickSchema = z.object({
  cp: z.number().nullable(),
  cr: z.union([z.literal('-'), z.number()]),
  curso: z.string(),
  ik: z.number(),
  reserva: z.boolean(),
  studentId: z.number(),
  turno: z.enum(['Noturno', 'Matutino', 'noturno', 'matutino', 'n', 'm']),
});
export type ComponentKick = z.infer<typeof componentKickSchema>;

export const helpFormResultSchema = z.object({
  success: z.boolean(),
});
export type HelpFormResult = z.infer<typeof helpFormResultSchema>;

export const requestErrorSchema = z.object({
  error: z.string(),
  message: z.string(),
  name: z.string(),
  status: z.number(),
  type: z.string(),
});
export type RequestError = z.infer<typeof requestErrorSchema>;
