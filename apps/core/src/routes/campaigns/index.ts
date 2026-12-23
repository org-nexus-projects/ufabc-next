import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { mongo } from 'mongoose';
import z from 'zod';

import { enqueueCampaignLeadConfirmation } from '@/jobs/campaign-lead-confirmation.js';
import { Campaign, campaignSlugPattern } from '@/models/Campaign.js';
import { CampaignLead } from '@/models/CampaignLead.js';

export const autoPrefix = '/public/campaigns';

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

const plugin: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/:campaign/lead',
    {
      bodyLimit: 1024,
      config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
      schema: {
        params: z.object({ campaign: z.string().regex(campaignSlugPattern) }),
        body: leadBody,
        response: { 200: success, 201: success },
      },
    },
    async (request, reply) => {
      const { nome, whatsapp } = request.body;
      const { campaign } = request.params;
      let lead;
      try {
        const definition = await Campaign.findOne({ slug: campaign })
          .select('status')
          .lean();
        if (!definition)
          return await reply.notFound('Campanha não encontrada.');
        if (definition.status !== 'active')
          return await reply.conflict(
            'A campanha está fechada para inscrições.'
          );

        lead = await CampaignLead.create({
          campaign,
          name: nome,
          whatsapp,
        });
      } catch (error) {
        const mongoCode =
          error instanceof mongo.MongoServerError ? error.code : undefined;
        const context = {
          campaign,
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

      const leadId = lead._id.toString();
      try {
        await enqueueCampaignLeadConfirmation(app, leadId, request.id);
      } catch (error) {
        request.log.error(
          {
            leadId,
            errorType: error instanceof Error ? error.name : undefined,
          },
          'Failed to enqueue campaign lead confirmation'
        );
      }

      return await reply.code(201).send({ ok: true });
    }
  );
};

export default plugin;
