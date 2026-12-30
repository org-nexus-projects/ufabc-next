import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import {
  authSessionResponseSchema,
  whatsappAuthBodySchema,
} from '@/schemas/v2/auth-sessions.js';
import { WhatsappAuthService } from '@/services/whatsapp-auth-service.js';

export const authenticationController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const whatsappAuthService = new WhatsappAuthService(
        request.context,
        app.jwt
      );
      const result = await whatsappAuthService.exchangeToken(request.body);

      return await reply.status(200).send(result);
    },
    method: 'POST',
    schema: {
      body: whatsappAuthBodySchema,
      response: {
        200: authSessionResponseSchema,
      },
    },
    url: '/auth/whatsapp-token',
  });
};
