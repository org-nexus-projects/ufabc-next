import { currentQuad } from '@next/utils';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import {
  requireAuth,
  studentAuth,
  validateInternalTokenAuthHook,
} from '@/hooks/auth.js';
import type {
  ListComponent,
  StudentComponent,
} from '@/schemas/v2/components.js';
import {
  componentClassStatisticsResponseSchema,
  componentCourseStatisticsResponseSchema,
  componentGroupUrlListSchema,
  componentKickListSchema,
  componentKicksParamsSchema,
  componentKicksQuerySchema,
  componentOffersQuerySchema,
  componentOffersResponseSchema,
  componentStatisticsListQuerySchema,
  componentStatisticsOverviewResponseSchema,
  componentStatisticsSeasonQuerySchema,
  componentStatisticsUsageResponseSchema,
  componentSubjectStatisticsResponseSchema,
  groupUrlsQuerySchema,
  listComponentsSchema,
  pendingGroupUrlQuerySchema,
  pendingGroupUrlResponseSchema,
  studentComponentListSchema,
  updateGroupUrlBodySchema,
  updateGroupUrlParamsSchema,
  updateGroupUrlQuerySchema,
  updateGroupUrlResponseSchema,
} from '@/schemas/v2/components.js';
import { ComponentPlanChatService } from '@/services/component-plan-chat-service.js';
import { ComponentsService } from '@/services/components-service.js';

const PUBLIC_STATISTICS_RATE_LIMIT = {
  groupId: 'public-statistics',
  max: 20,
  timeWindow: '1 minute',
};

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
    handler: async (request, reply) => {
      const componentsService = new ComponentsService(request.context);
      const result = await componentsService.updateGroupUrl({
        groupURL: request.body.groupURL,
        originKey: request.params.originKey,
        season: request.query.season,
      });

      return await reply.status(200).send(result);
    },
    method: 'PATCH',
    preHandler: [validateInternalTokenAuthHook],
    schema: {
      body: updateGroupUrlBodySchema,
      params: updateGroupUrlParamsSchema,
      querystring: updateGroupUrlQuerySchema,
      response: {
        200: updateGroupUrlResponseSchema,
      },
    },
    url: '/components/update-group-urls/:originKey',
  });

  app.route({
    handler: async (request, reply) => {
      const componentsService = new ComponentsService(request.context);
      const result = await componentsService.listGroupUrls(
        request.query.season
      );

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [validateInternalTokenAuthHook],
    schema: {
      querystring: groupUrlsQuerySchema,
      response: {
        200: componentGroupUrlListSchema,
      },
    },
    url: '/components/group-urls',
  });

  app.route({
    handler: async (request, reply) => {
      const { season } = request.query;
      const cacheKey = `list:components:${season}`;

      const cached =
        await request.redisService.getJSON<ListComponent[]>(cacheKey);
      if (cached) {
        return await reply.status(200).send(cached);
      }

      const componentsService = new ComponentsService(request.context);
      const mappedComponents = await componentsService.listComponents(season);

      await request.redisService.setJSON(cacheKey, mappedComponents, '1h');

      return await reply.status(200).send(mappedComponents);
    },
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
    handler: async (request, reply) => {
      const componentsService = new ComponentsService(request.context);
      const offers = await componentsService.listComponentOffers(
        request.query.season
      );

      return await reply.status(200).send(offers);
    },
    method: 'GET',
    schema: {
      querystring: componentOffersQuerySchema,
      response: {
        200: componentOffersResponseSchema,
      },
    },
    url: '/components/offers',
  });

  app.route({
    handler: async (request, reply) => {
      const { season } = request.query;
      const cacheKey = `list:student-components:${season}`;

      const cached =
        await request.redisService.getJSON<StudentComponent[]>(cacheKey);
      if (cached) {
        return await reply.status(200).send(cached);
      }

      const componentsService = new ComponentsService(request.context);
      const mappedComponents =
        await componentsService.listStudentComponents(season);

      await request.redisService.setJSON(cacheKey, mappedComponents, '1h');

      return await reply.status(200).send(mappedComponents);
    },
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
    config: { rateLimit: PUBLIC_STATISTICS_RATE_LIMIT },
    handler: async (request, reply) => {
      const componentsService = new ComponentsService(request.context);
      const result = await componentsService.getUsageStatistics(
        request.query.season
      );

      return await reply.status(200).send(result);
    },
    logLevel: 'silent',
    method: 'GET',
    schema: {
      querystring: componentStatisticsSeasonQuerySchema,
      response: { 200: componentStatisticsUsageResponseSchema },
    },
    url: '/components/statistics/usage',
  });

  app.route({
    config: { rateLimit: PUBLIC_STATISTICS_RATE_LIMIT },
    handler: async (request, reply) => {
      const componentsService = new ComponentsService(request.context);
      const result = await componentsService.getStatisticsOverview(
        request.query.season
      );

      return await reply.status(200).send(result);
    },
    logLevel: 'silent',
    method: 'GET',
    schema: {
      querystring: componentStatisticsSeasonQuerySchema,
      response: { 200: componentStatisticsOverviewResponseSchema },
    },
    url: '/components/statistics/overview',
  });

  app.route({
    config: { rateLimit: PUBLIC_STATISTICS_RATE_LIMIT },
    handler: async (request, reply) => {
      const componentsService = new ComponentsService(request.context);
      const result = await componentsService.listClassStatistics(request.query);

      return await reply.status(200).send(result);
    },
    logLevel: 'silent',
    method: 'GET',
    schema: {
      querystring: componentStatisticsListQuerySchema,
      response: { 200: componentClassStatisticsResponseSchema },
    },
    url: '/components/statistics/classes',
  });

  app.route({
    config: { rateLimit: PUBLIC_STATISTICS_RATE_LIMIT },
    handler: async (request, reply) => {
      const componentsService = new ComponentsService(request.context);
      const result = await componentsService.listSubjectStatistics(
        request.query
      );

      return await reply.status(200).send(result);
    },
    logLevel: 'silent',
    method: 'GET',
    schema: {
      querystring: componentStatisticsListQuerySchema,
      response: { 200: componentSubjectStatisticsResponseSchema },
    },
    url: '/components/statistics/subjects',
  });

  app.route({
    config: { rateLimit: PUBLIC_STATISTICS_RATE_LIMIT },
    handler: async (request, reply) => {
      const componentsService = new ComponentsService(request.context);
      const result = await componentsService.listCourseStatistics(
        request.query
      );

      return await reply.status(200).send(result);
    },
    logLevel: 'silent',
    method: 'GET',
    schema: {
      querystring: componentStatisticsListQuerySchema,
      response: { 200: componentCourseStatisticsResponseSchema },
    },
    url: '/components/statistics/courses',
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
