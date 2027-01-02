import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { ARCHIVE_READERS } from '@/constants.js';
import { requirePermission } from '@/middlewares/auth.js';
import {
  archiveDownloadResponseSchema,
  archiveListQuerySchema,
  archiveListResponseSchema,
  archiveParamsSchema,
} from '@/schemas/archives.js';
import { ArchiveMonitoringService } from '@/services/archive-monitoring-service.js';

export const archivesController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const filter = request.query;
      const archiveMonitoringService = new ArchiveMonitoringService(
        request.context
      );
      const archives = await archiveMonitoringService.listArchives(filter);

      return await reply.status(200).send(archives);
    },
    method: 'GET',
    preHandler: [requirePermission(ARCHIVE_READERS)],
    schema: {
      querystring: archiveListQuerySchema,
      response: { 200: archiveListResponseSchema },
    },
    url: '/archives',
  });

  app.route({
    handler: async (request, reply) => {
      const { archiveId } = request.params;
      const archiveMonitoringService = new ArchiveMonitoringService(
        request.context
      );
      const download =
        await archiveMonitoringService.createDownloadUrl(archiveId);

      return await reply.status(200).send(download);
    },
    method: 'GET',
    preHandler: [requirePermission(ARCHIVE_READERS)],
    schema: {
      params: archiveParamsSchema,
      response: { 200: archiveDownloadResponseSchema },
    },
    url: '/archives/:archiveId/download',
  });
};
