import { currentQuad } from '@next/utils';
import { Types } from 'mongoose';
import { z } from 'zod';

import { Component } from '@/models/Component.js';
import { COURSE_SHIFTS } from '@/models/Student.js';

export const componentArchiveSchema = z
  .object({
    viewurl: z.string().url(),
    fullname: z.string(),
    shortname: z.string().optional(),
    idnumber: z.string().optional(),
    id: z.number(),
    startdate: z.number().optional(),
  })
  .array();

export interface PopulatedComponent extends Omit<
  Component,
  'teoria' | 'pratica' | 'subject'
> {
  teoria: { _id: Types.ObjectId; name: string } | null;
  pratica: { _id: Types.ObjectId; name: string } | null;
  subject: { _id: Types.ObjectId; name: string } | null;
}

export const listComponentItemSchema = z.object({
  identifier: z.string().nullable(),
  codigo: z.string().nullable(),
  disciplina_id: z.number().nullable(),
  subject: z.string(),
  turma: z.string(),
  turno: z.enum(['diurno', 'noturno']),
  vagas: z.number(),
  requisicoes: z.number(),
  campus: z.enum(['sao bernardo', 'santo andre', 'sbc', 'sa']),
  teoria: z.string().nullable(),
  pratica: z.string().nullable(),
  teoriaId: z.string().nullable(),
  praticaId: z.string().nullable(),
  season: z.string(),
  groupURL: z.string().nullable(),
  uf_cod_turma: z.string(),
  subjectId: z.string(),
});

export const listComponentsSchema = z.array(listComponentItemSchema);

export type ListComponent = z.infer<typeof listComponentItemSchema>;

export const componentOffersQuerySchema = z.object({
  season: z
    .string()
    .regex(/^\d{4}:[123]$/)
    .default(() => currentQuad()),
});

export const componentsListQuerySchema = z.object({
  season: z.string().default(() => currentQuad()),
});

export const componentArchivesHeadersSchema = z.object({
  'session-id': z.string(),
  'sess-key': z.string(),
});

export const componentArchivesAcceptedResponseSchema = z.object({
  status: z.literal('success'),
});

export const componentMetadataBodySchema = z.object({
  userMessage: z.string(),
});

export const componentMetadataQuerySchema = z.object({
  externalKey: z.string().optional(),
  season: z.string().default('2026:2'),
});

export const componentMetadataResponseSchema = z.object({
  data: z.unknown().nullish(),
  status: z.literal('success'),
});

export const componentOfferSchema = z.object({
  alternateUfabcComponentId: z.number().nullable(),
  campus: z.string(),
  componentClass: z.string(),
  componentKey: z.string(),
  courses: z
    .array(
      z.object({
        UFCourseId: z.number(),
        category: z.string(),
        name: z.string().nullish(),
      })
    )
    .nullable(),
  credits: z.number(),
  freshmanVacancies: z.number().nullable(),
  highDemand: z.boolean().nullable(),
  name: z.string(),
  season: z.string(),
  shift: z.string(),
  subjectKey: z.string(),
  teachers: z.array(
    z.object({
      isSecondary: z.boolean(),
      name: z.string(),
      role: z.string(),
    })
  ),
  timetable: z.array(
    z.object({
      classroomCode: z.string().nullable(),
      dayOfTheWeek: z.string().nullable(),
      endTime: z.string().nullable(),
      frequency: z.string().nullable(),
      periodicity: z.string().nullable(),
      scheduleType: z.string().nullable(),
      startTime: z.string().nullable(),
      unparsed: z.string().nullable(),
    })
  ),
  tpi: z.object({
    individual: z.number(),
    practice: z.number(),
    theory: z.number(),
  }),
  ufClassroomCode: z.string(),
  ufComponentCode: z.string(),
  ufComponentId: z.number(),
  vacancies: z.number(),
  veteranVacancies: z.number().nullable(),
});

export const componentOffersResponseSchema = z.array(componentOfferSchema);

export type ComponentOffer = z.infer<typeof componentOfferSchema>;

export const studentComponentItemSchema = z.object({
  disciplina_id: z.number(),
  pratica: z.string().nullable(),
  praticaId: z.string().nullable(),
  subjectId: z.string(),
  teoria: z.string().nullable(),
  teoriaId: z.string().nullable(),
});

export const studentComponentListSchema = z.array(studentComponentItemSchema);

export type StudentComponent = z.infer<typeof studentComponentItemSchema>;

export const getComponentSchema = z.object({
  _id: z.string(),
  origin_key: z.string().nullable(),
  disciplina: z.string(),
  disciplina_id: z.number().nullable(),
  codigo: z.string().nullable(),
  turma: z.string(),
  turno: z.enum(['diurno', 'noturno']),
  vagas: z.number(),
  campus: z.enum(['sao bernardo', 'santo andre', 'sbc', 'sa']),
  season: z.string(),
  uf_cod_turma: z.string(),
  identifier: z.string().nullable(),
  metadata: z.any().nullable().optional(),
});

export const pendingGroupUrlQuerySchema = z.object({
  origin_key: z.string().optional(),
  season: z.string(),
});

export const pendingGroupUrlResponseSchema = z.union([
  z.object({
    data: z.any().array(),
  }),
  z.object({
    hasGroupUrl: z.boolean(),
  }),
]);

export const updateGroupUrlParamsSchema = z.object({
  originKey: z.string(),
});

export const updateGroupUrlQuerySchema = z.object({
  season: z.string().default(() => currentQuad()),
});

export const updateGroupUrlBodySchema = z.object({
  groupURL: z.string().nullable(),
});

export const updateGroupUrlResponseSchema = z.object({
  groupURL: z.string().nullable(),
  message: z.string(),
  originKey: z.string(),
  season: z.string(),
});

export const groupUrlsQuerySchema = z.object({
  season: z.string().default(() => currentQuad()),
});

export const componentGroupUrlSchema = z.object({
  groupURL: z.string(),
  uf_cod_turma: z.string(),
});

export const componentGroupUrlListSchema = z.array(componentGroupUrlSchema);

export type ComponentGroupUrl = z.infer<typeof componentGroupUrlSchema>;

const seasonQuerySchema = z
  .string()
  .refine((value) => {
    const [year, quad] = value.split(':');
    return Boolean(year && quad);
  })
  .default(currentQuad());

const kickCriterionSchema = z.enum(['reserva', 'turno', 'ik', 'cp', 'cr']);

export const componentKicksParamsSchema = z.object({
  componentId: z.coerce.number().int(),
});

export const componentKicksQuerySchema = z.object({
  season: seasonQuerySchema,
  sort: kickCriterionSchema.optional(),
  studentId: z.coerce.number().optional(),
});

export const componentKickItemSchema = z.object({
  cp: z.number().nullable(),
  cr: z.union([z.literal('-'), z.number()]),
  curso: z.string(),
  ik: z.number(),
  reserva: z.boolean(),
  studentId: z.number(),
  turno: z.enum(COURSE_SHIFTS),
});

export const componentKickListSchema = z.array(componentKickItemSchema);

export type ComponentKick = z.infer<typeof componentKickItemSchema>;
export type KickCriterion = z.infer<typeof kickCriterionSchema>;

export const componentStatisticsSeasonQuerySchema = z.object({
  season: z.string().default(() => currentQuad()),
});

export const componentStatisticsListQuerySchema = z.object({
  season: z.string().default(() => currentQuad()),
  turno: z.enum(['diurno', 'noturno']).optional(),
  courseId: z.coerce.number().int().optional(),
  sort: z.enum(['deficit', 'ratio', 'vagas', 'requisicoes']).default('deficit'),
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type ComponentStatisticsListQuery = z.infer<
  typeof componentStatisticsListQuerySchema
>;

const componentClassStatisticsSchema = z.object({
  deficit: z.number(),
  disciplina: z.string(),
  ratio: z.number(),
  requisicoes: z.number(),
  turma: z.string(),
  turno: z.enum(['diurno', 'noturno']),
  vagas: z.number(),
});

export const componentClassStatisticsResponseSchema = z.object({
  data: z.array(componentClassStatisticsSchema),
  total: z.number(),
});

const componentSubjectStatisticsSchema = z.object({
  deficit: z.number(),
  disciplina: z.string(),
  ratio: z.number(),
  requisicoes: z.number(),
  vagas: z.number(),
});

export const componentSubjectStatisticsResponseSchema = z.object({
  data: z.array(componentSubjectStatisticsSchema),
  total: z.number(),
});

const componentCourseStatisticsSchema = z.object({
  _id: z.number(),
  deficit: z.number(),
  ratio: z.number(),
  requisicoes: z.number(),
  vagas: z.number(),
});

export const componentCourseStatisticsResponseSchema = z.object({
  data: z.array(componentCourseStatisticsSchema),
  total: z.number(),
});

export const componentStatisticsOverviewResponseSchema = z.object({
  deficit: z.number(),
});

export const componentStatisticsUsageResponseSchema = z.object({
  comments: z.number(),
  currentAlunos: z.number(),
  enrollments: z.number(),
  subjects: z.number(),
  teachers: z.number(),
  totalAlunos: z.number(),
  users: z.number(),
});
