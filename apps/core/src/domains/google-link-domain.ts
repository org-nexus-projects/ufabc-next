import { Types } from 'mongoose';
import { z } from 'zod';

import { GOOGLE_LINK_TOKEN_TTL_SECONDS } from '@/constants.js';
import { AccountTokenDomain } from '@/domains/account-token-domain.js';

const googleLinkSchema = z.object({
  purpose: z.literal('google-link'),
  userId: z.string().refine((value) => Types.ObjectId.isValid(value)),
});

export class GoogleLinkDomain {
  private readonly tokenDomain = new AccountTokenDomain();

  createToken(userId: string) {
    const payload = JSON.stringify({ purpose: 'google-link', userId });
    return this.tokenDomain.createToken(payload, GOOGLE_LINK_TOKEN_TTL_SECONDS);
  }

  readUserId(linkToken: string) {
    try {
      const payload = JSON.parse(this.tokenDomain.verifyToken(linkToken));
      return googleLinkSchema.parse(payload).userId;
    } catch {
      return null;
    }
  }
}
