import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { jwtVerifyHook } from '@/hooks/jwt-verify.js';
import { validateInternalTokenAuthHook } from '@/hooks/validate-token.js';
import {
  confirmUserBodySchema,
  confirmUserResponseSchema,
  googleLinkResponseSchema,
  messageResponseSchema,
  recoverUserResponseSchema,
  signUpResponseSchema,
  userInfoResponseSchema,
  userRaParamsSchema,
  userRaResponseSchema,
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

  app.route({
    handler: async (request, reply) => {
      const usersService = new UsersService(request.context, { jwt: app.jwt });
      const info = await usersService.getAccountInfo(request.user._id);

      return await reply.status(200).send(info);
    },
    method: 'GET',
    preHandler: [jwtVerifyHook],
    schema: {
      response: { 200: userInfoResponseSchema },
    },
    url: '/users/me',
  });

  app.route({
    handler: async (request, reply) => {
      const usersService = new UsersService(request.context, { jwt: app.jwt });
      const result = await usersService.deactivateAccount(request.user._id);

      return await reply.status(200).send(result);
    },
    method: 'DELETE',
    preHandler: [jwtVerifyHook],
    schema: {
      response: { 200: messageResponseSchema },
    },
    url: '/users/me',
  });

  app.route({
    handler: async (request, reply) => {
      const usersService = new UsersService(request.context, { jwt: app.jwt });
      const result = await usersService.findByRa(request.params.ra);

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [validateInternalTokenAuthHook],
    schema: {
      params: userRaParamsSchema,
      response: { 200: userRaResponseSchema },
    },
    url: '/users/by-ra/:ra',
  });

  app.route({
    handler: async (request, reply) => {
      const usersService = new UsersService(request.context, { jwt: app.jwt });
      const result = usersService.createGoogleLink(request.user._id);

      return await reply.status(200).send(result);
    },
    method: 'POST',
    preHandler: [jwtVerifyHook],
    schema: {
      response: { 200: googleLinkResponseSchema },
    },
    url: '/users/me/google-link',
  });

  app.route({
    handler: async (request, reply) => {
      const usersService = new UsersService(request.context, { jwt: app.jwt });
      const result = await usersService.resendConfirmationEmail(
        request.user._id
      );

      return await reply.status(200).send(result);
    },
    method: 'POST',
    preHandler: [jwtVerifyHook],
    schema: {
      response: { 200: messageResponseSchema },
    },
    url: '/users/me/confirmation-email',
  });

  app.route({
    handler: async (request, reply) => {
      const usersService = new UsersService(request.context, { jwt: app.jwt });
      const result = await usersService.confirmAccount(request.body.token);

      return await reply.status(200).send(result);
    },
    method: 'POST',
    preHandler: [jwtVerifyHook],
    schema: {
      body: confirmUserBodySchema,
      response: { 200: confirmUserResponseSchema },
    },
    url: '/users/me/confirmation',
  });
};
