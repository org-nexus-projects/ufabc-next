import { camelCase, startCase } from 'lodash-es';
import { z } from 'zod';

import { objectIdSchema } from './archives.js';
import { conceptSchema } from './reviews.js';

const subjectDistributionSchema = z.object({
  conceito: conceptSchema,
  count: z.number(),
});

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
});

export const subjectParamsSchema = z.object({
  subjectId: objectIdSchema,
});

export const subjectReviewsResponseSchema = z.object({
  general: z.object({
    count: z.number(),
    distribution: z.array(subjectDistributionSchema),
  }),
  specific: z.array(
    z.object({
      _id: z.object({ mainTeacher: z.string().nullable() }),
      count: z.number(),
      cr_professor: z.union([z.number(), z.string()]),
      distribution: z.array(subjectDistributionSchema),
      teacher: teacherSummarySchema.nullable(),
    })
  ),
  subject: z.object({
    name: z.string(),
  }),
});
