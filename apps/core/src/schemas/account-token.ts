import { Types } from 'mongoose';
import { z } from 'zod';

export const confirmationPayloadSchema = z.object({
  email: z.email(),
});

export const googleLinkPayloadSchema = z.object({
  purpose: z.literal('google-link'),
  userId: z.string().refine((value) => Types.ObjectId.isValid(value)),
});
