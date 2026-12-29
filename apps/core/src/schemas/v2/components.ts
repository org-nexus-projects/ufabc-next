import { currentQuad } from '@next/utils';
import { z } from 'zod';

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
  season: z.string(),
  origin_key: z.string().optional(),
});

export const pendingGroupUrlResponseSchema = z.union([
  z.object({
    data: z.any().array(),
  }),
  z.object({
    hasGroupUrl: z.boolean(),
  }),
]);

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
  sort: kickCriterionSchema.optional(),
  season: seasonQuerySchema,
  studentId: z.coerce.number().optional(),
});

export const componentKickItemSchema = z.object({
  studentId: z.number(),
  cr: z.union([z.literal('-'), z.number()]),
  cp: z.number().nullable(),
  ik: z.number(),
  reserva: z.boolean(),
  turno: z.enum(COURSE_SHIFTS),
  curso: z.string(),
});

export const componentKickListSchema = z.array(componentKickItemSchema);

export type ComponentKick = z.infer<typeof componentKickItemSchema>;
export type KickCriterion = z.infer<typeof kickCriterionSchema>;
