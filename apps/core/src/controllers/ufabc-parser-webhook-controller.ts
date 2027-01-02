import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES } from '@/constants.js';

import { parserWebhookAuth } from '@/middlewares/auth.js';
import {
  UfabcParserWebhookSchema,
  ufabcParserWebhookHeadersSchema,
} from '@/schemas/ufabc-parser-webhook.js';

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

      await request.redisService.setJSON(
        `webhook:${deliveryId}`,
        'processed',
        '24h'
      );

      const queueConnector = new QueueConnector(request.context);

      if ('eventType' in request.body) {
        await queueConnector.dispatch(
          JOB_NAMES.COMPONENT_FILE_PROCESSING,
          request.body
        );

        return reply.send({ received: true, deliveryId });
      }

      await queueConnector.dispatch(
        JOB_NAMES.UFABC_PARSER_WEBHOOK_PROCESSING,
        {
          deliveryId,
          event: eventType,
          timestamp,
          data: request.body.data,
        }
      );

      request.log.info(
        { deliveryId, jobName: JOB_NAMES.UFABC_PARSER_WEBHOOK_PROCESSING },
        'Webhook accepted and queued for processing'
      );

      return reply.send({
        received: true,
        deliveryId,
      });
    },
  });
};
