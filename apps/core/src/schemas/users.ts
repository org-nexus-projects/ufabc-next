import { z } from 'zod';

export const userRaSchema = z.object({
  ra: z.string().regex(/^\d{8,15}$/u),
});

export const userRaParamsSchema = z.object({
  ra: z.string().regex(/^\d+$/u),
});

export const signUpResponseSchema = z.union([
  z.object({ token: z.string() }),
  z.object({ maskedEmail: z.string() }),
]);

export const recoverUserResponseSchema = z.object({
  status: z.literal('success'),
});

const oauthSchema = z.object({
  email: z.email().nullish(),
  emailFacebook: z.email().nullish(),
  emailGoogle: z.email().nullish(),
  facebook: z.string().nullish(),
  google: z.string().nullish(),
  picture: z.string().nullish(),
});

const userEmailSchema = z.union([
  z.email(),
  z.string().regex(/^[^@]{1,2}\*{3}@[^@\s]+$/u),
]);

export const userInfoResponseSchema = z.object({
  _id: z.string(),
  active: z.boolean(),
  confirmed: z.boolean(),
  createdAt: z.date(),
  email: userEmailSchema.nullish(),
  isSynced: z.boolean(),
  oauth: oauthSchema.nullish(),
  permissions: z.array(z.string()),
  ra: z.number().nullish(),
});

export const userRaResponseSchema = z.object({
  active: z.boolean(),
  confirmed: z.boolean(),
  ra: z.number().nullish(),
});

export const googleLinkResponseSchema = z.object({
  linkToken: z.string(),
});

export const messageResponseSchema = z.object({
  message: z.string(),
});

export const confirmUserBodySchema = z.object({
  token: z.string(),
});

export const confirmUserResponseSchema = z.object({
  token: z.string(),
});
