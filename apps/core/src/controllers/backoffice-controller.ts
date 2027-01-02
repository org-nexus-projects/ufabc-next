import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import {
  backofficeTokenBodySchema,
  backofficeTokenResponseSchema,
} from '@/schemas/v2/backoffice.js';
import { BackofficeService } from '@/services/backoffice-service.js';

export const backofficeController: FastifyPluginAsyncZod = async (app) => {
  if (app.config.NODE_ENV !== 'dev') {
    return;
  }

  app.route({
    handler: async (request, reply) => {
      const backofficeService = new BackofficeService(
        request.context,
        app.jwt
      );
      const result = await backofficeService.issueToken(request.body.email);

      if (result === null) {
        return reply.badRequest();
      }

      return await reply.status(200).send(result);
    },
    method: 'POST',
    schema: {
      body: backofficeTokenBodySchema,
      response: { 200: backofficeTokenResponseSchema },
    },
    url: '/token',
  });
};
