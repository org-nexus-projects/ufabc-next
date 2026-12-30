import { z } from 'zod';

import {
  STUDENT_SESSION_AUDIENCE,
  STUDENT_SESSION_SCOPE,
} from '@/constants.js';

export const authProviderSchema = z.enum(['sigaa', 'matricula', 'moodle']);

export type AuthProvider = z.infer<typeof authProviderSchema>;

export const authCredentialsSchema = z.object({
  sessKey: z.string().min(1).optional(),
  sessionId: z.string().min(1),
  viewId: z.string().min(1).optional(),
});

export const authSessionBodySchema = z
  .object({
    credentials: authCredentialsSchema,
    provider: authProviderSchema,
  })
  .superRefine((value, context) => {
    if (
      value.provider === 'moodle' &&
      value.credentials.sessKey === undefined
    ) {
      context.addIssue({
        code: 'custom',
        message: 'sessKey is required for moodle sessions',
        path: ['credentials', 'sessKey'],
      });
    }
  });

export const authSessionResponseSchema = z.object({
  token: z.string(),
});

export const studentSessionClaimsSchema = z.object({
  aud: z.literal(STUDENT_SESSION_AUDIENCE),
  exp: z.number(),
  iat: z.number(),
  ra: z.string().nullable(),
  scope: z.literal(STUDENT_SESSION_SCOPE),
  src: authProviderSchema,
  sub: z.string().min(1),
});

export type AuthSessionBody = z.infer<typeof authSessionBodySchema>;
export type StudentIdentity = {
  login: string;
  provider: AuthProvider;
  ra: string | null;
};
export type StudentSessionClaims = z.infer<typeof studentSessionClaimsSchema>;

export const whatsappAuthBodySchema = z.object({
  component: z.string().min(1),
  token: z.string().min(1),
});
