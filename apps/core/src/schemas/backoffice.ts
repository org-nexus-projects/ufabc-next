import { z } from 'zod';

export const backofficeTokenBodySchema = z.object({
  email: z.email(),
});

export const backofficeTokenResponseSchema = z.object({
  token: z.string(),
});
