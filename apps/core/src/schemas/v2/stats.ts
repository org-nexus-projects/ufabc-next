import { currentQuad } from '@next/utils';
import { z } from 'zod';

export const statsSeasonQuerySchema = z.object({
  season: z.string().default(() => currentQuad()),
});

export const statsListQuerySchema = z.object({
  season: z.string().default(() => currentQuad()),
  turno: z.enum(['diurno', 'noturno']).optional(),
  courseId: z.coerce.number().int().optional(),
  sort: z.enum(['deficit', 'ratio', 'vagas', 'requisicoes']).default('deficit'),
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type StatsListQuery = z.infer<typeof statsListQuerySchema>;

const statsClassSchema = z.object({
  deficit: z.number(),
  disciplina: z.string(),
  ratio: z.number(),
  requisicoes: z.number(),
  turma: z.string(),
  turno: z.enum(['diurno', 'noturno']),
  vagas: z.number(),
});

export const statsClassesResponseSchema = z.object({
  data: z.array(statsClassSchema),
  total: z.number(),
});

const statsSubjectSchema = z.object({
  deficit: z.number(),
  disciplina: z.string(),
  ratio: z.number(),
  requisicoes: z.number(),
  vagas: z.number(),
});

export const statsSubjectsResponseSchema = z.object({
  data: z.array(statsSubjectSchema),
  total: z.number(),
});

const statsCourseSchema = z.object({
  _id: z.number(),
  deficit: z.number(),
  ratio: z.number(),
  requisicoes: z.number(),
  vagas: z.number(),
});

export const statsCoursesResponseSchema = z.object({
  data: z.array(statsCourseSchema),
  total: z.number(),
});

export const statsOverviewResponseSchema = z.object({
  deficit: z.number(),
});

export const statsUsageResponseSchema = z.object({
  comments: z.number(),
  currentAlunos: z.number(),
  enrollments: z.number(),
  subjects: z.number(),
  teachers: z.number(),
  totalAlunos: z.number(),
  users: z.number(),
});
