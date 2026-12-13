import type { FastifySchema } from 'fastify';
import { z } from 'zod';

const tags = ['CourseStats'];

const crDistributionSchema = z.object({
  _id: z.string(),
  total: z.number(),
  point: z.string(),
});

export const seasonStatsSchema = z.object({
  ca_quad: z.number(),
  ca_acumulado: z.number(),
  cr_quad: z.number(),
  cr_acumulado: z.number(),
  cp_acumulado: z.number(),
  percentage_approved: z.number(),
  accumulated_credits: z.number(),
  period_credits: z.number(),
  season: z.string(),
  quad: z.number(),
  year: z.number(),
});

export type CRDistribution = z.infer<typeof crDistributionSchema>;

export const gradesStatsSchema = {
  tags,
  response: {
    200: crDistributionSchema.array(),
  },
} satisfies FastifySchema;

export const userGradesSchema = {
  tags,
  response: {
    200: seasonStatsSchema.array(),
  },
} satisfies FastifySchema;

const vinculoCoefficientsSchema = z.object({
  ca: z.number().nullable(),
  cp: z.number().nullable(),
  cr: z.number().nullable(),
  season: z.string().nullable(),
});

const vinculoHistoryPointSchema = z.object({
  ca: z.number(),
  cp: z.number(),
  cr: z.number(),
  season: z.string(),
});

export const studentVinculoSchema = z.object({
  campus: z.string().nullable(),
  coefficients: vinculoCoefficientsSchema.nullable(),
  course: z.string().nullable(),
  entryPeriod: z.string().nullable(),
  history: vinculoHistoryPointSchema.array(),
  modality: z.string().nullable(),
  season: z.string().nullable(),
  shift: z.string().nullable(),
  studentCourseKey: z.string().nullable(),
  studentHistoryKey: z.string().nullable(),
});

export type StudentVinculoResponse = z.infer<typeof studentVinculoSchema>;

export const userVinculosSchema = {
  tags,
  response: {
    200: z.object({
      ra: z.number(),
      vinculos: studentVinculoSchema.array(),
    }),
  },
} satisfies FastifySchema;
