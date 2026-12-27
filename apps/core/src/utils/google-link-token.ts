import { Types } from 'mongoose';
import { z } from 'zod';

import { Config } from '@/config.js';
import { GOOGLE_LINK_TOKEN_TTL_SECONDS } from '@/constants.js';
import { createToken, verifyToken } from '@/plugins/custom/token-generator.js';

const googleLinkSchema = z.object({
  purpose: z.literal('google-link'),
  userId: z.string().refine((value) => Types.ObjectId.isValid(value)),
});

export function createGoogleLinkToken(userId: string) {
  const payload = JSON.stringify({ purpose: 'google-link', userId });
  return createToken(payload, Config, GOOGLE_LINK_TOKEN_TTL_SECONDS);
}

export function readGoogleLinkToken(linkToken: string) {
  try {
    const payload = JSON.parse(verifyToken(linkToken, Config));
    return googleLinkSchema.parse(payload).userId;
  } catch {
    return null;
  }
}
