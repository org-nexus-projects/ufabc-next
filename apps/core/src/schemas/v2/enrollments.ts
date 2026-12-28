import { z } from 'zod';

import { objectIdSchema } from './archives.js';

const enrollmentDateSchema = z.union([z.date(), z.string()]);

export const enrollmentParamsSchema = z.object({
  enrollmentId: objectIdSchema,
});

export const userComponentsQuerySchema = z.object({
  season: z.string().optional(),
});

const enrollmentCommentSchema = z.object({
  _id: z.string(),
  comment: z.string(),
});

const enrollmentTeacherSchema = z.object({
  _id: z.string(),
  comment: enrollmentCommentSchema.nullish(),
  name: z.string(),
});

const enrollmentSubjectSchema = z.object({
  _id: z.string(),
  name: z.string(),
});

export const enrollmentResponseSchema = z.object({
  _id: z.string(),
  conceito: z.string().nullish(),
  comments: z.array(z.enum(['teoria', 'pratica'])),
  creditos: z.number().nullish(),
  disciplina: z.string(),
  pratica: enrollmentTeacherSchema.nullable(),
  quad: z.number(),
  subject: enrollmentSubjectSchema.nullable(),
  teoria: enrollmentTeacherSchema.nullable(),
  updatedAt: enrollmentDateSchema,
  year: z.number(),
});

export const enrollmentListResponseSchema = z.array(enrollmentResponseSchema);

export const userComponentResponseSchema = z.object({
  campus: z.string().nullish(),
  codigo: z.string(),
  groupURL: z.string().nullish(),
  pratica: z.string(),
  season: z.string(),
  subject: z.string(),
  teoria: z.string(),
  turma: z.string().nullish(),
  turno: z.string().nullish(),
  uf_cod_turma: z.string(),
});

export const userComponentListResponseSchema = z.array(
  userComponentResponseSchema
);
