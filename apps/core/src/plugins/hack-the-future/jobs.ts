import { defineJob } from '@next/queues/client';
import type { FastifyInstance } from 'fastify';
import z from 'zod';

import { CampaignLead, CAMPAIGN, confirmationKeyPrefix } from './model.js';

const retryDelay = 30_000;
const pendingRecoveryAge = 5 * 60_000;
const text = `*UFABC Next | Inscrição confirmada*

Você está na lista de espera da camiseta Hack the Future, uma edição comemorativa de 30 peças numeradas que apoia a fundação do Nexus.

Quando a pré-venda abrir, nossa equipe vai falar com você por aqui para confirmar seu interesse, as compras serão efetuadas por pix para a conta do next. A inscrição é gratuita e não reserva uma unidade.

Veja a camiseta e a tabela de medidas: https://ufabcnext.com/camiseta`;

export const requestCampaignLeadConfirmationJob = defineJob(
  'request-campaign-lead-confirmation'
)
  .input(
    z.object({
      globalTraceId: z.string(),
      leadId: z.string().regex(/^[a-f0-9]{24}$/u),
    })
  )
  .retry(5, retryDelay, { delay: retryDelay, type: 'exponential' })
  .handler(async ({ app, job }) => {
    const { globalTraceId, leadId } = job.data;
    const pendingLead = {
      _id: leadId,
      campaign: CAMPAIGN,
      whatsappStatus: 'pending',
    } as const;
    try {
      const lead = await CampaignLead.findOne(pendingLead)
        .select('whatsapp')
        .lean();
      if (!lead) return;

      const connector = app.createCommunicationsConnector(globalTraceId);
      await connector.sendDirectMessage({
        idempotencyKey: confirmationKeyPrefix + leadId,
        text,
        whatsapp: lead.whatsapp,
      });

      await CampaignLead.updateOne(pendingLead, {
        $set: { whatsappQueuedAt: new Date(), whatsappStatus: 'queued' },
      });
    } catch (error) {
      if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) {
        try {
          await CampaignLead.updateOne(
            { ...pendingLead, whatsappRequestExhaustedAt: null },
            { $set: { whatsappRequestExhaustedAt: new Date() } }
          );
        } catch (exhaustionError) {
          app.log.error(
            { err: exhaustionError, globalTraceId, leadId },
            'Failed to record exhausted campaign confirmation attempts'
          );
        }
      }
      throw error;
    }
  });

export async function enqueueCampaignLeadConfirmation(
  app: FastifyInstance,
  leadId: string,
  globalTraceId = leadId
): Promise<void> {
  await app.manager.dispatch(
    requestCampaignLeadConfirmationJob.name,
    { globalTraceId, leadId },
    { deduplication: { id: confirmationKeyPrefix + leadId } }
  );
}

export const campaignLeadConfirmationRecoveryJob = defineJob(
  'campaign_lead_confirmation_recovery'
)
  .every('1 minute')
  .concurrency(1)
  .handler(async ({ app }) => {
    const pending = CampaignLead.find({
      campaign: CAMPAIGN,
      createdAt: { $lte: new Date(Date.now() - pendingRecoveryAge) },
      whatsappRequestExhaustedAt: null,
      whatsappStatus: 'pending',
    })
      .sort({ createdAt: 1 })
      .select('_id')
      .lean()
      .cursor({ batchSize: 20 });

    try {
      for await (const { _id } of pending) {
        await enqueueCampaignLeadConfirmation(app, _id.toString());
      }
    } finally {
      await pending.close();
    }
  });

export const hackTheFutureJobs = {
  [requestCampaignLeadConfirmationJob.name]: requestCampaignLeadConfirmationJob,
  [campaignLeadConfirmationRecoveryJob.name]:
    campaignLeadConfirmationRecoveryJob,
};
