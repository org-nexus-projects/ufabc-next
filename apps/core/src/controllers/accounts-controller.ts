import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { jwtVerifyHook } from '@/hooks/jwt-verify.js';
import {
  accountRaSchema,
  recoverAccountResponseSchema,
  signUpResponseSchema,
} from '@/schemas/v2/accounts.js';
import { AccountsService } from '@/services/accounts-service.js';
import { maskEmail } from '@/utils/mask-email.js';
import { buildSessionPayload } from '@/utils/session-payload.js';

const ACCOUNT_RATE_LIMIT = { max: 10, timeWindow: '1 minute' };

export const accountsController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    config: { rateLimit: ACCOUNT_RATE_LIMIT },
    handler: async (request, reply) => {
      const accountsService = new AccountsService(request.context);
      const { email, user } = await accountsService.signUp(
        request.user._id,
        request.body.ra
      );

      if (user.confirmed) {
        const token = app.jwt.sign(buildSessionPayload(user));
        return await reply.status(200).send({ token });
      }

      return await reply.status(200).send({ maskedEmail: maskEmail(email) });
    },
    method: 'POST',
    preHandler: [jwtVerifyHook],
    schema: {
      body: accountRaSchema,
      response: { 200: signUpResponseSchema },
    },
    url: '/accounts/sign-up',
  });

  app.route({
    config: { rateLimit: ACCOUNT_RATE_LIMIT },
    handler: async (request, reply) => {
      const accountsService = new AccountsService(request.context);
      await accountsService.recover(request.body.ra);

      return await reply.status(202).send({ status: 'success' });
    },
    method: 'POST',
    schema: {
      body: accountRaSchema,
      response: { 202: recoverAccountResponseSchema },
    },
    url: '/accounts/recover',
  });
};
