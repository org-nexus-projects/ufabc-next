import { z } from 'zod';

import { Config } from '@/config.js';
import { createToken, verifyToken } from '@/plugins/custom/token-generator.js';

const confirmationPayloadSchema = z.object({
  email: z.email(),
});

export class ConfirmationDomain {
  createToken(email: string) {
    return createToken(JSON.stringify({ email }), Config);
  }

  readEmail(token: string) {
    try {
      const payload = JSON.parse(verifyToken(token, Config));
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
