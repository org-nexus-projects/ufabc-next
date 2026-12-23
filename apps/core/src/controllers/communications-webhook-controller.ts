import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { validateInternalTokenAuthHook } from '@/hooks/validate-token.js';
import {
  communicationsWebhookSchema,
  directMessageStatusChangeSchema,
} from '@/schemas/v2/webhook/communications.js';
import { applyDirectMessageStatusChange } from '@/services/campaign-lead-confirmation-events.js';

export const CommunicationsIncomingWebhookController: FastifyPluginAsyncZod =
  async (app) => {
    app.route({
      method: 'POST',
      url: '/webhooks/communications',
      schema: communicationsWebhookSchema,
      preHandler: validateInternalTokenAuthHook,
      handler: async (request, reply) => {
        const { data, eventKey, eventType, occurredAt } = request.body;

        if (eventType !== 'communications.direct_message.status_change') {
          return reply.send({ ok: true });
        }

        const parsed = directMessageStatusChangeSchema.safeParse(data);
        if (!parsed.success) {
          return reply.badRequest('Invalid direct message status change');
        }

        await applyDirectMessageStatusChange({
          data: parsed.data,
          eventKey,
          occurredAt: new Date(occurredAt),
        });

        return reply.send({ ok: true });
      },
    });
  };
