import { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { PARSER_WEBHOOK_SUPPORTED_EVENTS } from '@/constants.js';
import { WebhookService } from '@/services/webhook-service.js';

import { createUfabcParserWebhookAuthHook } from '../hooks/ufabc-parser-webhook-auth.js';
import { UfabcParserWebhookSchema } from '../schemas/v2/webhook/ufabc-parser.js';

export const UfabcParserIncomingWebhookController: FastifyPluginAsyncZod =
  async (app) => {
    const webhookAuthHook = createUfabcParserWebhookAuthHook(app);

    app.route({
      method: 'POST',
      url: '/webhooks/ufabc-parser',
      schema: {
        headers: z.object({
          'x-api-key': z.string().describe('API key for authentication'),
          'x-webhook-event': z
            .enum(PARSER_WEBHOOK_SUPPORTED_EVENTS)
            .describe('Event type'),
          'x-webhook-delivery-id': z
            .string()
            .uuid()
            .describe('Unique delivery ID'),
          'x-webhook-timestamp': z
            .string()
            .datetime()
            .describe('Event timestamp'),
        }),
        body: UfabcParserWebhookSchema,
        tags: ['webhook', 'ufabc-parser'],
        hide: true,
      },
      config: {
        rateLimit: false,
      },
      preHandler: webhookAuthHook,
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

        const isDuplicate = await request.redisService.getJSON<string>(
          `webhook:${deliveryId}`
        );

        if (isDuplicate) {
          request.log.info(
            { deliveryId },
            'Duplicate webhook delivery detected'
          );
          return reply.send({
            received: true,
            ignored: true,
            message: 'Duplicate delivery',
          });
        }

        const webhookService = new WebhookService(request.context);
        const result = await webhookService.acceptDelivery({
          ...request.body,
          deliveryId,
          timestamp,
        });

        // only after queueing: a delivery that failed must be accepted again
        await request.redisService.setJSON(
          `webhook:${deliveryId}`,
          'processed',
          '24h'
        );

        return reply.send(result);
      },
    });
  };
