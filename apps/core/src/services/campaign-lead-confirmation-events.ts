import type { DirectMessageWebhookResult } from '@next/connectors/communications';

import { CampaignLead, confirmationKeyPrefix } from '@/models/CampaignLead.js';

const confirmationStatus = {
  awaiting_delivery: 'awaiting_delivery',
  delivered: 'delivered',
  manual_review: 'pending_review',
  failed: 'failed',
} as const;

export async function applyDirectMessageStatusChange({
  data,
  occurredAt,
}: {
  data: DirectMessageWebhookResult & { idempotencyKey: string };
  occurredAt: Date;
}) {
  if (!data.idempotencyKey.startsWith(confirmationKeyPrefix)) return;
  const leadId = data.idempotencyKey.slice(confirmationKeyPrefix.length);
  if (!/^[a-f0-9]{24}$/u.test(leadId)) return;

  const reason = data.status === 'failed' ? data.reason : undefined;

  await CampaignLead.updateOne(
    {
      _id: leadId,
      $or: [
        { confirmationStatusAt: null },
        { confirmationStatusAt: { $lt: occurredAt } },
      ],
    },
    {
      $set: {
        confirmationStatus: confirmationStatus[data.status],
        confirmationStatusAt: occurredAt,
        ...(reason && { confirmationStatusReason: reason }),
      },
      ...(!reason && { $unset: { confirmationStatusReason: 1 } }),
    }
  );
}
