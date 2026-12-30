import { z } from 'zod';

export const authProviderSchema = z.enum(['sigaa', 'matricula', 'moodle']);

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
    if (value.provider === 'moodle' && value.credentials.sessKey === undefined) {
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

export type AuthSessionBody = z.infer<typeof authSessionBodySchema>;
