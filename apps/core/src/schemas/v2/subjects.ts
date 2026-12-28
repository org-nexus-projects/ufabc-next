import { camelCase, startCase } from 'lodash-es';
import { z } from 'zod';

import { objectIdSchema } from './archives.js';
import {
  generalReviewResponseSchema,
  reviewDistributionSchema,
} from './reviews.js';

const teacherSummarySchema = z.object({
  _id: z.string(),
  name: z.string(),
});

export const searchSubjectsQuerySchema = z.object({
  q: z
    .string()
    .transform((str) => startCase(camelCase(str)))
    .transform((str) => str.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')),
});

export const searchSubjectsResponseSchema = z.object({
  data: z.array(
    z.object({
      _id: z.string(),
      name: z.string(),
    })
  ),
  total: z.number(),
});

export const subjectParamsSchema = z.object({
  subjectId: objectIdSchema,
});

export const subjectReviewsResponseSchema = z.object({
  general: generalReviewResponseSchema,
  specific: z.array(
    z.object({
      _id: z.object({ mainTeacher: z.string().nullable() }),
      count: z.number(),
      cr_professor: z.union([z.number(), z.string()]).nullish(),
      cr_medio: z.number().nullish(),
      distribution: z.array(reviewDistributionSchema),
      teacher: teacherSummarySchema.nullable(),
    })
  ),
  subject: teacherSummarySchema,
});
