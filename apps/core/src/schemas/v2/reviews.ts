import { z } from 'zod';

export const conceptSchema = z.enum([
  'A',
  'B',
  'C',
  'D',
  'F',
  'O',
  'I',
  'E',
  '-',
]);

export const reviewDistributionSchema = z.object({
  conceito: conceptSchema,
  count: z.number(),
  cr_medio: z.number().nullish(),
  eadCount: z.number().nullish(),
});

export const generalReviewResponseSchema = z.object({
  count: z.number(),
  distribution: z.array(reviewDistributionSchema),
  eadCount: z.number(),
});
