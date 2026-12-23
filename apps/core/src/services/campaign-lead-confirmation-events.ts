import type { DirectMessageWebhookResult } from '@next/connectors/communications';
import { mongo } from 'mongoose';

import {
  CampaignLead,
  CAMPAIGN,
  confirmationKeyPrefix,
} from '@/models/CampaignLead.js';

type DirectMessageStatusChange = {
  data: DirectMessageWebhookResult & { idempotencyKey: string };
  eventKey: string;
  occurredAt: Date;
};

export async function applyDirectMessageStatusChange({
  data,
  eventKey,
  occurredAt,
}: DirectMessageStatusChange) {
  if (!data.idempotencyKey.startsWith(confirmationKeyPrefix)) return;
  const leadId = data.idempotencyKey.slice(confirmationKeyPrefix.length);
  if (!/^[a-f0-9]{24}$/u.test(leadId)) return;

  await CampaignLead.init();
  try {
    await CampaignLead.updateOne(
      {
        _id: leadId,
        campaign: CAMPAIGN,
        whatsappEventKeys: { $ne: eventKey },
        $or: [
          { whatsappLastEventAt: null },
          { whatsappLastEventAt: { $lt: occurredAt } },
        ],
      },
      {
        $addToSet: { whatsappEventKeys: eventKey },
        $set: {
          whatsappLastEventAt: occurredAt,
          whatsappStatus: data.status,
          ...(data.status === 'sent' && { whatsappMessageId: data.messageId }),
          ...(data.status === 'manual_review' && {
            whatsappReviewAt: occurredAt,
          }),
        },
        ...(data.status !== 'manual_review' && {
          $unset: { whatsappReviewAt: 1 },
        }),
      }
    );
  } catch (error) {
    if (
      error instanceof mongo.MongoServerError &&
      error.code === 11000 &&
      error.keyPattern?.whatsappEventKeys === 1
    ) {
      return;
    }
    throw error;
  }
}
