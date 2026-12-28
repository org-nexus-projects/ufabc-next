import { z } from 'zod';

import { AccountTokenDomain } from '@/domains/account-token-domain.js';

const confirmationPayloadSchema = z.object({
  email: z.email(),
});

export class ConfirmationDomain {
  private readonly tokenDomain = new AccountTokenDomain();

  createToken(email: string) {
    return this.tokenDomain.createToken(JSON.stringify({ email }));
  }

  readEmail(token: string) {
    try {
      const payload = JSON.parse(this.tokenDomain.verifyToken(token));
      const parsed = confirmationPayloadSchema.safeParse(payload);

      if (!parsed.success) {
        return null;
      }

      return parsed.data.email;
    } catch {
      return null;
    }
  }
}
