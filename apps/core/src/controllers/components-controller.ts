import { currentQuad } from '@next/utils';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import {
  requireAuth,
  studentAuth,
  validateInternalTokenAuthHook,
} from '@/hooks/auth.js';
import {
  componentKickListSchema,
  componentKicksParamsSchema,
  componentKicksQuerySchema,
  listComponentsSchema,
  pendingGroupUrlQuerySchema,
  pendingGroupUrlResponseSchema,
  studentComponentListSchema,
} from '@/schemas/v2/components.js';
import { ComponentPlanChatService } from '@/services/component-plan-chat-service.js';
import { ComponentsService } from '@/services/components-service.js';

type SeasonQuery = { Querystring: { season: string } };

async function sendCachedComponents<T>(
  request: FastifyRequest<SeasonQuery>,
  reply: FastifyReply,
  cachePrefix: string,
  loadComponents: (service: ComponentsService, season: string) => Promise<T>
) {
  const { season } = request.query;
  const cacheKey = `${cachePrefix}:${season}`;
  const cached = await request.redisService.getJSON<T>(cacheKey);

  if (cached) {
    return await reply.status(200).send(cached);
  }

  const componentsService = new ComponentsService(request.context);
  const components = await loadComponents(componentsService, season);

  await request.redisService.setJSON(cacheKey, components, '1h');

  return await reply.status(200).send(components);
}

const componentsController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const session = {
        sessKey: request.headers['sess-key'],
        sessionId: request.headers['session-id'],
      };

      const hasLock = await request.acquireLock(session.sessionId, '24h');
      const isDevelopment = app.config.NODE_ENV !== 'prod';

      if (!hasLock && !isDevelopment) {
        request.log.debug(
          { sessionId: session.sessionId },
          'Archives already processing'
        );
        return await reply.status(202).send({ status: 'success' });
      }

      const componentsService = new ComponentsService(request.context);
      await componentsService.verifyUserForArchives(session);
      await componentsService.processComponentArchives(session);

      return await reply.status(202).send({
        status: 'success',
      });
    },
    method: 'POST',
    onError: async (request) => {
      const sessionId = request.headers['session-id'];
      if (sessionId !== undefined && sessionId.length > 0) {
        await request.releaseLock(sessionId);
      }
    },
    preHandler: [studentAuth],
    schema: {
      headers: z.object({
        'sess-key': z.string(),
        'session-id': z.string(),
      }),
      response: {
        202: z.object({
          status: z.string(),
        }),
      },
    },
    url: '/components/archives',
  });

  app.route({
    handler: async (request, reply) => {
      const { origin_key, season } = request.query;
      const componentsService = new ComponentsService(request.context);
      const result = await componentsService.listPendingGroupUrl(
        season,
        origin_key
      );

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [validateInternalTokenAuthHook],
    schema: {
      querystring: pendingGroupUrlQuerySchema,
      response: {
        200: pendingGroupUrlResponseSchema,
      },
    },
    url: '/components/pending-group-url',
  });

  app.route({
    handler: async (request, reply) =>
      await sendCachedComponents(
        request,
        reply,
        'list:components',
        (service, season) => service.listComponents(season)
      ),
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      querystring: z.object({
        season: z.string().default(currentQuad()),
      }),
      response: {
        200: listComponentsSchema,
      },
    },
    url: '/components',
  });

  app.route({
    handler: async (request, reply) =>
      await sendCachedComponents(
        request,
        reply,
        'list:student-components',
        (service, season) => service.listStudentComponents(season)
      ),
    method: 'GET',
    preHandler: [studentAuth],
    schema: {
      querystring: z.object({
        season: z.string().default(currentQuad()),
      }),
      response: {
        200: studentComponentListSchema,
      },
    },
    url: '/student/components',
  });

  app.route({
    handler: async (request, reply) => {
      const componentsService = new ComponentsService(request.context);
      const result = await componentsService.listComponentKicks({
        componentId: request.params.componentId,
        season: request.query.season,
        sort: request.query.sort,
        studentId: request.query.studentId,
      });

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [studentAuth],
    schema: {
      params: componentKicksParamsSchema,
      querystring: componentKicksQuerySchema,
      response: {
        200: componentKickListSchema,
      },
    },
    url: '/student/components/:componentId/kicks',
  });

  app.route({
    handler: async (request, reply) => {
      const { externalKey, season } = request.query;
      const { userMessage } = request.body as { userMessage: string };

      let response: unknown = null;

      if (externalKey !== undefined) {
        const chatService = new ComponentPlanChatService(request.context);
        response = await chatService.answer({
          externalKey,
          season,
          userMessage,
        });
      }

      return await reply.status(200).send({
        data: response,
        status: 'success',
      });
    },
    method: 'POST',
    preHandler: [validateInternalTokenAuthHook],
    schema: {
      body: z.object({
        userMessage: z.string(),
      }),
      querystring: z.object({
        externalKey: z.string().optional(),
        season: z.string().default('2026:2'),
      }),
      response: {
        200: z.object({
          data: z.any().optional(),
          status: z.string(),
        }),
      },
    },
    url: '/components/metadata',
  });
};

export default componentsController;
