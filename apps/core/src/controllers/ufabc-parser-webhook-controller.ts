import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { parserWebhookAuth } from '@/middlewares/auth.js';
import {
  UfabcParserWebhookSchema,
  ufabcParserWebhookHeadersSchema,
} from '@/schemas/ufabc-parser-webhook.js';
import { ParserWebhookService } from '@/services/parser-webhook-service.js';

export const ufabcParserWebhookController: FastifyPluginAsyncZod = async (
  app
) => {
  app.route({
    method: 'POST',
    url: '/webhooks/ufabc-parser',
    schema: {
      headers: ufabcParserWebhookHeadersSchema,
      body: UfabcParserWebhookSchema,
      tags: ['webhook', 'ufabc-parser'],
      hide: true,
    },
    config: {
      rateLimit: false,
    },
    preHandler: [parserWebhookAuth],
    handler: async (request, reply) => {
      const deliveryId = request.headers['x-webhook-delivery-id'];
      const eventType = request.headers['x-webhook-event'];
      const timestamp = request.headers['x-webhook-timestamp'];

      request.log.info(
        {
          deliveryId,
          event: eventType,
          timestamp,
        },
        'Incoming webhook received from UFABC Parser'
      );

      const service = new ParserWebhookService(request.context);
      const result = await service.receiveWebhook({
        data: request.body.data,
        deliveryId,
        event: eventType,
        timestamp,
      });

      return await reply.status(200).send(result);
    },
  });
};
