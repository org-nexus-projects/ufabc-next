import z from 'zod';

import { campaignSlugPattern } from '@/models/Campaign.js';

const brazilianPhone = /^[1-9][0-9](?:9[0-9]{8}|[2-5][0-9]{7})$/u;
const namePart = /^\p{L}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*\.?$/u;
const leadBody = z.object({
  nome: z
    .string()
    .trim()
    .max(80)
    .refine((name) => {
      const parts = name.split(/\p{Zs}+/u);
      return parts.length >= 2 && parts.every((part) => namePart.test(part));
    }, 'Informe seu nome e sobrenome, com até 80 caracteres.'),
  whatsapp: z
    .string()
    .trim()
    .max(24)
    .regex(/^\+?[0-9 ()-]+$/u)
    .transform((phone) => {
      const digits = phone.replaceAll(/\D/gu, '');
      return /^55\d{10,11}$/u.test(digits) ? digits.slice(2) : digits;
    })
    .pipe(z.string().regex(brazilianPhone))
    .transform((phone) => `55${phone}`),
});
const success = z.object({ ok: z.literal(true) });

const params = z.object({ slug: z.string().regex(campaignSlugPattern) });
const querystring = z.object({});

export const campaignLeadSignupSchema = {
  params,
  querystring,
  body: leadBody,
  response: { 200: success, 201: success },
};

export const campaignLeadsExportSchema = {
  params,
  querystring,
  response: { 200: z.string() },
};

export type CampaignLeadBody = z.infer<typeof leadBody>;
