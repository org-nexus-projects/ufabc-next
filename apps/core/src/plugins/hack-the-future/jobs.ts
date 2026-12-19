import type { DirectMessageWebhookResult } from '@next/connectors/communications';
import { defineJob } from '@next/queues/client';
import type { FastifyInstance } from 'fastify';

import { CampaignLead, CAMPAIGN } from './model.js';

const recoveryJobName = 'campaign_lead_confirmation_recovery';
const minute = 60_000;
function confirmationKey(leadId: string) {
  return `shirt-confirmation-${leadId}`;
}
const text = `*UFABC Next | Inscrição confirmada*

Você está na lista de espera da camiseta Hack the Future, uma edição comemorativa de 30 peças numeradas que apoia a fundação do Nexus.

Quando a pré-venda abrir, nossa equipe vai falar com você por aqui para confirmar seu interesse, as compras serão efetuadas por pix para a conta do next. A inscrição é gratuita e não reserva uma unidade.

Veja a camiseta e a tabela de medidas: https://ufabcnext.com/camiseta`;

export async function applyReceipt(
  leadId: string,
  receipt: DirectMessageWebhookResult
) {
  if (receipt.status === 'manual_review') {
    const lead = { _id: leadId, campaign: CAMPAIGN };
    const marked = await CampaignLead.updateOne(
      {
        ...lead,
        whatsappReviewAt: null,
        whatsappStatus: { $in: ['pending', 'queued'] },
      },
      {
        $set: { whatsappReviewAt: new Date(), whatsappStatus: receipt.status },
        $unset: { whatsappNextAttemptAt: 1 },
      }
    );
    // A duplicate or stale review event needs no change on an existing lead.
    return marked.matchedCount > 0 || Boolean(await CampaignLead.exists(lead));
  }

  const result = await CampaignLead.updateOne(
    {
      _id: leadId,
      campaign: CAMPAIGN,
      whatsappStatus: { $in: ['pending', 'queued', 'manual_review'] },
    },
    {
      $set: {
        whatsappMessageId:
          receipt.status === 'sent' ? receipt.messageId : undefined,
        whatsappStatus: receipt.status,
      },
      $unset: { whatsappNextAttemptAt: 1, whatsappReviewAt: 1 },
    }
  );
  if (result.matchedCount) {
    return true;
  }
  // A repeated webhook can acknowledge a result that was already applied.
  return Boolean(
    await CampaignLead.exists({
      _id: leadId,
      campaign: CAMPAIGN,
      whatsappStatus: receipt.status,
      ...(receipt.status === 'sent'
        ? { whatsappMessageId: receipt.messageId }
        : {}),
    })
  );
}

function due() {
  return {
    $or: [
      { whatsappNextAttemptAt: null },
      { whatsappNextAttemptAt: { $lte: new Date() } },
    ],
  };
}

export async function submitCampaignLeadConfirmation(
  app: FastifyInstance,
  leadId: string,
  traceId?: string
) {
  const lead = await CampaignLead.findOneAndUpdate(
    { _id: leadId, campaign: CAMPAIGN, whatsappStatus: 'pending', ...due() },
    {
      $inc: { whatsappAttempts: 1 },
      $set: {
        whatsappAttemptedAt: new Date(),
        whatsappNextAttemptAt: new Date(Date.now() + minute),
      },
    },
    { returnDocument: 'after' }
  ).lean();
  if (!lead) {
    return;
  }
  try {
    const connector = app.createCommunicationsConnector(traceId ?? leadId);
    await connector.sendDirectMessage({
      idempotencyKey: confirmationKey(leadId),
      text,
      whatsapp: lead.whatsapp,
    });
    // A webhook can advance the lead before the POST returns.
    await CampaignLead.updateOne(
      { _id: leadId, campaign: CAMPAIGN, whatsappStatus: 'pending' },
      {
        $set: { whatsappQueuedAt: new Date(), whatsappStatus: 'queued' },
        $unset: { whatsappNextAttemptAt: 1 },
      }
    );
  } catch {
    const delay =
      minute * Math.min(60, 2 ** (lead.whatsappAttempts - 1)) +
      Math.random() * 15_000;
    await CampaignLead.updateOne(
      {
        _id: leadId,
        whatsappAttempts: lead.whatsappAttempts,
        whatsappStatus: 'pending',
      },
      { $set: { whatsappNextAttemptAt: new Date(Date.now() + delay) } }
    );
    throw new Error('Campaign confirmation submission failed');
  }
}

export async function recoverConfirmations(app: FastifyInstance) {
  const pending = await CampaignLead.find({
    campaign: CAMPAIGN,
    whatsappStatus: 'pending',
    ...due(),
  })
    .sort({ whatsappNextAttemptAt: 1 })
    .limit(20)
    .select('_id')
    .lean();
  let failures = 0;
  for (let i = 0; i < pending.length; i += 5) {
    const batch = await Promise.allSettled(
      pending.slice(i, i + 5).map(async ({ _id }) => {
        await submitCampaignLeadConfirmation(app, _id.toString());
      })
    );
    failures += batch.filter((result) => result.status === 'rejected').length;
  }
  if (failures) {
    throw new Error(`Failed to reconcile ${failures} campaign confirmation(s)`);
  }
}

export const campaignLeadConfirmationRecoveryJob = defineJob(recoveryJobName)
  .every('1 minute')
  .handler(async ({ app }) => {
    await recoverConfirmations(app);
  });

export const hackTheFutureJobs = {
  [recoveryJobName]: campaignLeadConfirmationRecoveryJob,
};
