import { z } from 'zod';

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

export const coefficientTermSchema = termCoefficientsSchema.extend({
  quad: z.number(),
  season: z.string(),
  year: z.number(),
});

export const coefficientHistoryResponseSchema = z.array(coefficientTermSchema);

export const crDistributionItemSchema = z.object({
  _id: z.string(),
  total: z.number(),
});

export const crDistributionResponseSchema = z.array(crDistributionItemSchema);

const graduationCoefficientsSchema = z.record(
  z.string(),
  z.record(z.string(), termCoefficientsSchema)
);

export const graduationHistorySchema = z.object({
  coefficients: graduationCoefficientsSchema,
  curso: z.string(),
  entryPeriod: z.string().nullish(),
  grade: z.string(),
  shift: z.string().nullish(),
});

export const graduationHistoryListResponseSchema = z.object({
  docs: z.array(graduationHistorySchema),
});
