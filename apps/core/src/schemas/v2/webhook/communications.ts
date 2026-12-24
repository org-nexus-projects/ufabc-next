import { directMessageResult } from '@next/connectors/communications';
import { z } from 'zod';

import { COMMUNICATIONS_WEBHOOK_EVENTS } from '@/constants.js';

const directMessageStatusChangeSchema = directMessageResult.and(
  z.object({
    idempotencyKey: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/u),
  })
);

export const communicationsWebhookSchema = {
  params: z.object({}),
  querystring: z.object({}),
  body: z.object({
    data: directMessageStatusChangeSchema,
    eventKey: z.string().min(1).max(128),
    eventType: z.literal(
      COMMUNICATIONS_WEBHOOK_EVENTS.DIRECT_MESSAGE_STATUS_CHANGE
    ),
    occurredAt: z.iso.datetime({ offset: true }),
  }),
  response: {
    200: z.object({ ok: z.literal(true) }),
  },
  tags: ['webhook', 'communications'],
  hide: true,
};

export const communicationsWebhookJobSchema =
  communicationsWebhookSchema.body.extend({
    globalTraceId: z.string(),
  });
