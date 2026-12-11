import { defineJob } from '@next/queues/client';
import { UnrecoverableError } from 'bullmq';
import type { FastifyInstance } from 'fastify';
import z from 'zod';

import { CampaignLead, CAMPAIGN } from './model.js';

export const confirmationJobName = 'campaign_lead_confirmation';
const recoveryJobName = 'campaign_lead_confirmation_recovery';

const retryDelay = 60_000;
const sendingTimeout = 5 * 60_000;
const receiptCheckInterval = 60 * 60_000;
const receiptCheckWindow = 24 * receiptCheckInterval;
const confirmationKey = (leadId: string) => `shirt-confirmation-${leadId}`;

export function enqueueCampaignLeadConfirmation(
  app: FastifyInstance,
  leadId: string,
  globalTraceId?: string
) {
  return app.manager.dispatch(
    confirmationJobName,
    { leadId, globalTraceId },
    { deduplication: { id: leadId } }
  );
}

export const campaignLeadConfirmationJob = defineJob(confirmationJobName)
  .input(
    z.object({
      leadId: z.string().regex(/^[a-f0-9]{24}$/),
      globalTraceId: z.string().optional(),
    })
  )
  .concurrency(1)
  .rateLimit(1, 2 * 60_000)
  .handler(async ({ job, app }) => {
    if (!app.config.COMMUNICATIONS_URL) {
      throw new UnrecoverableError('COMMUNICATIONS_URL is not configured');
    }

    const lead = await CampaignLead.findOneAndUpdate(
      {
        _id: job.data.leadId,
        campaign: CAMPAIGN,
        whatsappStatus: 'pending',
      },
      { $set: { whatsappStatus: 'sending', whatsappAttemptedAt: new Date() } },
      { returnDocument: 'after' }
    ).lean();
    if (!lead) return;

    let status: 'pending' | 'sent' | 'uncertain' = 'uncertain';
    try {
      const connector = app.createCommunicationsConnector(
        job.data.globalTraceId ?? job.data.leadId
      );
      const result = await connector.sendDirectMessage({
        idempotencyKey: confirmationKey(job.data.leadId),
        whatsapp: lead.whatsapp,
        text: 'Você entrou na lista de espera da camiseta do UFABC Next! Quando a pré-venda começar, nossa equipe entrará em contato por aqui para confirmar seu interesse.',
      });
      status = result.status;
      if (result.statusCode === 401) {
        app.log.error('Communications rejected the campaign credentials');
      }
    } catch {
      // A lost response can occur after WhatsApp accepted the message.
      app.log.warn(
        { leadId: job.data.leadId },
        'Campaign WhatsApp confirmation outcome is uncertain'
      );
    }

    await CampaignLead.updateOne(
      { _id: lead._id, whatsappStatus: 'sending' },
      { $set: { whatsappStatus: status } }
    );
    return { status };
  });

export const campaignLeadConfirmationRecoveryJob = defineJob(recoveryJobName)
  .every('1 minute')
  .handler(async ({ app }) => {
    if (!app.config.COMMUNICATIONS_URL) {
      throw new UnrecoverableError('COMMUNICATIONS_URL is not configured');
    }

    const now = Date.now();
    const sendingCutoff = new Date(now - sendingTimeout);
    await CampaignLead.updateMany(
      {
        campaign: CAMPAIGN,
        whatsappStatus: 'sending',
        whatsappAttemptedAt: { $lt: sendingCutoff },
      },
      { $set: { whatsappStatus: 'uncertain' } }
    );

    const pending = await CampaignLead.find({
      campaign: CAMPAIGN,
      whatsappStatus: 'pending',
      $or: [
        { whatsappAttemptedAt: { $exists: false } },
        { whatsappAttemptedAt: { $lt: new Date(now - retryDelay) } },
      ],
    })
      .select('_id')
      .sort({ whatsappAttemptedAt: 1 })
      .limit(100)
      .lean();

    for (const lead of pending) {
      await enqueueCampaignLeadConfirmation(app, lead._id.toString());
    }

    const unconfirmed = await CampaignLead.find({
      campaign: CAMPAIGN,
      whatsappStatus: 'uncertain',
      whatsappAttemptedAt: {
        $gte: new Date(now - receiptCheckWindow),
        $lt: sendingCutoff,
      },
      $or: [
        { whatsappReceiptCheckedAt: { $exists: false } },
        {
          whatsappReceiptCheckedAt: {
            $lt: new Date(now - receiptCheckInterval),
          },
        },
      ],
    })
      .select('_id')
      .sort({ whatsappAttemptedAt: 1 })
      .limit(5)
      .lean();

    await Promise.all(
      unconfirmed.map(async ({ _id }) => {
        const leadId = _id.toString();
        let confirmed = false;
        try {
          const connector = app.createCommunicationsConnector(leadId);
          confirmed =
            (await connector.getDirectMessageReceipt(
              confirmationKey(leadId)
            )) === 'sent';
        } catch {
          app.log.warn(
            { leadId: _id },
            'Could not check campaign WhatsApp receipt'
          );
        }
        await CampaignLead.updateOne(
          { _id, whatsappStatus: 'uncertain' },
          {
            $set: {
              whatsappStatus: confirmed ? 'sent' : 'uncertain',
              whatsappReceiptCheckedAt: new Date(),
            },
          }
        );
      })
    );
  });

export const hackTheFutureJobs = {
  [confirmationJobName]: campaignLeadConfirmationJob,
  [recoveryJobName]: campaignLeadConfirmationRecoveryJob,
};
