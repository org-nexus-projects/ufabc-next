import { z } from 'zod';

import { REDIRECT_TARGETS, REQUESTERS } from '@/constants.js';

export const googleLoginQuerySchema = z.object({
  linkToken: z.string().optional(),
  redirectTarget: z.enum(REDIRECT_TARGETS).optional(),
  requesterKey: z.enum(REQUESTERS).optional(),
});

export const googleCallbackQuerySchema = z.object({
  code: z.string().min(1),
  state: z.string(),
});

export type LegacyGoogleUser = {
  displayName: string;
  emails: Array<{ account: string; value: string }>;
  etag: string;
  id: string;
  image: { url: string };
  kind: string;
  language: string;
  nickname: string;
};
