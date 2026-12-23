import { directMessageResult } from '@next/connectors/communications';
import { z } from 'zod';

export const communicationsWebhookSchema = {
  params: z.object({}),
  querystring: z.object({}),
  body: z.object({
    data: z.record(z.string(), z.unknown()),
    eventKey: z.string().min(1).max(128),
    eventType: z.string().min(1).max(128),
    occurredAt: z.iso.datetime({ offset: true }),
  }),
  response: {
    200: z.object({ ok: z.literal(true) }),
  },
  tags: ['webhook', 'communications'],
  hide: true,
};

export const directMessageStatusChangeSchema = directMessageResult.and(
  z.object({
    idempotencyKey: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/u),
  })
);
