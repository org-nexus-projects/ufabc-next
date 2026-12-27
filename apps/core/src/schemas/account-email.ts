import { z } from 'zod';

export const accountEmailSchema = z.object({
  email: z.string(),
  kind: z.enum(['Confirmation', 'Recover']),
  userId: z.string(),
});

export type AccountEmail = z.infer<typeof accountEmailSchema>;
