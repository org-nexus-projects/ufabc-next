import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';
import { mongo } from 'mongoose';
import z from 'zod';

import { submitCampaignLeadConfirmation } from './jobs.js';
import { CampaignLead, CAMPAIGN } from './model.js';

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

export default (function publicRoutes(app, _options, done) {
  app.post(
    `/${CAMPAIGN}/lead`,
    {
      bodyLimit: 1024,
      config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
      schema: { body: leadBody, response: { 200: success, 201: success } },
    },
    async (request, reply) => {
      const { nome, whatsapp } = request.body;
      let lead;
      try {
        lead = await CampaignLead.create({
          campaign: CAMPAIGN,
          name: nome,
          whatsapp,
        });
      } catch (error) {
        const mongoCode =
          error instanceof mongo.MongoServerError ? error.code : undefined;
        const context = {
          campaign: CAMPAIGN,
          mongoCode,
        };

        if (mongoCode === 11_000) {
          request.log.info(context, 'Campaign lead already registered');
          return await reply.code(200).send({ ok: true });
        }

        request.log.error(
          {
            ...context,
            errorType: error instanceof Error ? error.name : undefined,
          },
          'Failed to save a campaign lead'
        );
        return await reply.serviceUnavailable(
          'Não foi possível gravar a inscrição.'
        );
      }

      reply.code(201).send({ ok: true });
      const leadId = lead._id.toString();
      // oxlint-disable-next-line promise/prefer-await-to-then -- Recovery owns retries after the HTTP response.
      void submitCampaignLeadConfirmation(app, leadId, request.id).catch(
        (error) => {
          request.log.warn(
            {
              leadId,
              errorMessage: error instanceof Error ? error.message : undefined,
            },
            'Campaign wpp confirmation remains pending'
          );
        }
      );

      return await reply;
    }
  );
  done();
} satisfies FastifyPluginCallbackZod);
