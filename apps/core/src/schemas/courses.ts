import { z } from 'zod';

export const courseResponseSchema = z.object({
  curso_id: z.number().int().nullish(),
  name: z.string(),
});

export const courseListResponseSchema = z.array(courseResponseSchema);
