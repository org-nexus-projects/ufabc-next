import { z } from 'zod';

export const helpRequestResponseSchema = z.object({
  success: z.literal(true),
});
