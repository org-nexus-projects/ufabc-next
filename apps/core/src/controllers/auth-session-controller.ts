import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import {
  authSessionBodySchema,
  authSessionResponseSchema,
} from '@/schemas/v2/auth-sessions.js';
import { AuthSessionService } from '@/services/auth-session-service.js';

const SESSION_RATE_LIMIT = { max: 10, timeWindow: '1 minute' };

export const authSessionController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    config: { rateLimit: SESSION_RATE_LIMIT },
    handler: async (request, reply) => {
      const authSessionService = new AuthSessionService(request.context);
      const result = await authSessionService.createSession(
        request.body,
        request.redisService
      );

      return await reply.status(200).send(result);
    },
    method: 'POST',
    schema: {
      body: authSessionBodySchema,
      response: { 200: authSessionResponseSchema },
    },
    url: '/auth/session',
  });
};
