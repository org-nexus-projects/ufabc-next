import { mongo } from 'mongoose';

import type { DirectMessageStatusChange } from '@/controllers/communications-events-controller.js';

import { CampaignLead, CAMPAIGN, confirmationKeyPrefix } from './model.js';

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
        $unset: {
          whatsappNextAttemptAt: 1,
          ...(data.status !== 'manual_review' && { whatsappReviewAt: 1 }),
        },
      }
    );
  } catch (error) {
    // The unique index also catches a delivery key previously applied to another lead.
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
