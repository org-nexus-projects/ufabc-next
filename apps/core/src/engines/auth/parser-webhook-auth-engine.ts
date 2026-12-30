import type { FastifyRequest } from 'fastify';

import { Config } from '@/config.js';
import { InvalidWebhookApiKey } from '@/errors/custom-errors.js';

import { RequestAuthEngine } from './auth-engine.js';

export class ParserWebhookAuthEngine extends RequestAuthEngine {
  authenticate = (request: FastifyRequest) => {
    const apiKey = request.headers['x-api-key'];
    const deliveryId = request.headers['x-webhook-delivery-id'];

    if (
      typeof apiKey !== 'string' ||
      apiKey !== Config.UFABC_PARSER_WEBHOOK_SECRET
    ) {
      request.log.warn({ deliveryId }, 'Invalid webhook API key');
      throw new InvalidWebhookApiKey();
    }

    return Promise.resolve();
  };
}
