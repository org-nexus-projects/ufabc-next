import { defineJob } from '@next/queues/client';
import type { FastifyInstance } from 'fastify';
import z from 'zod';

import { Campaign } from '@/models/Campaign.js';
import {
  CampaignLead,
  confirmationKeyPrefix,
  requestRetriesExhausted,
} from '@/models/CampaignLead.js';

const retryDelay = 30_000;
const pendingRecoveryAge = 5 * 60_000;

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
      confirmationStatus: 'pending_request',
    } as const;
    try {
      const lead = await CampaignLead.findOne(pendingLead)
        .select('campaign whatsapp')
        .lean();
      if (!lead) return;

      const campaign = await Campaign.findOne({ slug: lead.campaign })
        .select('confirmationMessage')
        .lean()
        .orFail();
      const connector = app.createCommunicationsConnector(globalTraceId);
      await connector.sendDirectMessage({
        idempotencyKey: confirmationKeyPrefix + leadId,
        text: campaign.confirmationMessage,
        whatsapp: lead.whatsapp,
      });

      await CampaignLead.updateOne(pendingLead, {
        $set: { confirmationStatus: 'requested' },
        $unset: { confirmationStatusReason: 1 },
      });
    } catch (error) {
      if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) {
        try {
          await CampaignLead.updateOne(pendingLead, {
            $set: { confirmationStatusReason: requestRetriesExhausted },
          });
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
      createdAt: { $lte: new Date(Date.now() - pendingRecoveryAge) },
      confirmationStatusReason: { $ne: requestRetriesExhausted },
      confirmationStatus: 'pending_request',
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
