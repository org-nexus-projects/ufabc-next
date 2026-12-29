import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { helpRequestResponseSchema } from '@/schemas/v2/help.js';
import { HelpRequestsService } from '@/services/help-requests-service.js';

export const helpController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const helpRequestsService = new HelpRequestsService(request.context);
      const result = await helpRequestsService.createHelpRequest(request);

      return await reply.status(201).send(result);
    },
    method: 'POST',
    schema: {
      consumes: ['multipart/form-data'],
      response: { 201: helpRequestResponseSchema },
    },
    url: '/help/requests',
  });
};
