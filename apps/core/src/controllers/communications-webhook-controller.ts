import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { JOB_NAMES } from '@/constants.js';
import { validateInternalTokenAuthHook } from '@/hooks/validate-token.js';
import { communicationsWebhookSchema } from '@/schemas/v2/webhook/communications.js';

export const CommunicationsIncomingWebhookController: FastifyPluginAsyncZod =
  async (app) => {
    app.route({
      method: 'POST',
      url: '/webhooks/communications',
      schema: communicationsWebhookSchema,
      preHandler: validateInternalTokenAuthHook,
      handler: async (request, reply) => {
        const { data, eventKey, eventType, occurredAt } = request.body;

        await app.manager.dispatch(
          JOB_NAMES.COMMUNICATIONS_WEBHOOK_PROCESSING,
          {
            data,
            eventKey,
            eventType,
            occurredAt,
            globalTraceId: request.id,
          }
        );

        return reply.send({ ok: true });
      },
    });
  };
