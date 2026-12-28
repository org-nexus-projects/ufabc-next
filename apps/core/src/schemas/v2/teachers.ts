import { camelCase, startCase } from 'lodash-es';
import { z } from 'zod';

import { objectIdSchema } from './archives.js';
import {
  generalReviewResponseSchema,
  reviewDistributionSchema,
} from './reviews.js';

export const searchTeachersQuerySchema = z.object({
  q: z
    .string()
    .transform((str) => startCase(camelCase(str)))
    .transform((str) => str.replace(/[\s#$()*+,.?[\\\]^{|}-]/g, '\\$&')),
});

export const searchTeachersResponseSchema = z.object({
  data: z.array(
    z.object({
      _id: z.string(),
      name: z.string(),
    })
  ),
  total: z.number(),
});

export const teacherParamsSchema = z.object({
  teacherId: objectIdSchema,
});

export const teacherReviewsResponseSchema = z.object({
  general: generalReviewResponseSchema,
  specific: z.array(
    z.object({
      _id: z.object({
        _id: z.string(),
        name: z.string(),
      }),
      count: z.number(),
      distribution: z.array(reviewDistributionSchema),
      eadCount: z.number(),
    })
  ),
  teacher: z.object({
    _id: z.string(),
    name: z.string(),
  }),
});
