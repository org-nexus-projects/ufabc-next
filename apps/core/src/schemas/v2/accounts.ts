import { z } from 'zod';

export const accountRaSchema = z.object({
  ra: z.string().regex(/^\d{8,15}$/),
});

export const signUpResponseSchema = z.union([
  z.object({ token: z.string() }),
  z.object({ maskedEmail: z.string() }),
]);

export const recoverAccountResponseSchema = z.object({
  status: z.literal('success'),
});
