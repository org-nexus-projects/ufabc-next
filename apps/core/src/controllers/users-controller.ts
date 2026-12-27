import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { jwtVerifyHook } from '@/hooks/jwt-verify.js';
import {
  recoverUserResponseSchema,
  signUpResponseSchema,
  userRaSchema,
} from '@/schemas/v2/users.js';
import { UsersService } from '@/services/users-service.js';

const USER_RATE_LIMIT = { max: 10, timeWindow: '1 minute' };

export const usersController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    config: { rateLimit: USER_RATE_LIMIT },
    handler: async (request, reply) => {
      const usersService = new UsersService(request.context, { jwt: app.jwt });
      const result = await usersService.signUp(
        request.user._id,
        request.body.ra
      );

      return await reply.status(200).send(result);
    },
    method: 'POST',
    preHandler: [jwtVerifyHook],
    schema: {
      body: userRaSchema,
      response: { 200: signUpResponseSchema },
    },
    url: '/users/sign-up',
  });

  app.route({
    config: { rateLimit: USER_RATE_LIMIT },
    handler: async (request, reply) => {
      const usersService = new UsersService(request.context, { jwt: app.jwt });
      await usersService.recover(request.body.ra);

      return await reply.status(202).send({ status: 'success' });
    },
    method: 'POST',
    schema: {
      body: userRaSchema,
      response: { 202: recoverUserResponseSchema },
    },
    url: '/users/recover',
  });
};
