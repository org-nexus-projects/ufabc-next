import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { mongo } from 'mongoose';
import z from 'zod';

import { enqueueCampaignLeadConfirmation } from './jobs.js';
import { CampaignLead, CAMPAIGN } from './model.js';

const brazilianPhone = /^[1-9][0-9](?:9[0-9]{8}|[2-5][0-9]{7})$/;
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
    .regex(/^\+?[0-9 ()-]+$/)
    .transform((phone) => {
      const digits = phone.replace(/\D/g, '');
      return /^55\d{10,11}$/.test(digits) ? digits.slice(2) : digits;
    })
    .pipe(z.string().regex(brazilianPhone))
    .transform((phone) => `55${phone}`),
});
const success = z.object({ ok: z.literal(true) });

const routes: FastifyPluginAsyncZod = async (app) => {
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
          name: nome,
          whatsapp: whatsapp,
          mongoCode,
        };

        if (mongoCode === 11000) {
          request.log.info(context, 'Campaign lead already registered');
          return reply.code(200).send({ ok: true });
        }

        request.log.error(
          {
            ...context,
            errorType: error instanceof Error ? error.name : undefined,
          },
          'Failed to save a campaign lead'
        );
        return reply.serviceUnavailable('Não foi possível gravar a inscrição.');
      }

      if (app.config.NODE_ENV === 'prod' && app.config.COMMUNICATIONS_URL) {
        const leadId = lead._id.toString();
        void enqueueCampaignLeadConfirmation(app, leadId, request.id).catch(
          () => {
            request.log.warn(
              { leadId },
              'Campaign wpp confirmation remains pending'
            );
          }
        );
      }

      return reply.code(201).send({ ok: true });
    }
  );
};

export default routes;
