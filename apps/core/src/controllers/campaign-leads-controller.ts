import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { adminHook } from '@/hooks/admin.js';
import { jwtVerifyHook } from '@/hooks/jwt-verify.js';
import {
  campaignLeadsExportSchema,
  campaignLeadSignupSchema,
} from '@/schemas/v2/campaign-leads.js';
import { CampaignLeadsService } from '@/services/campaign-leads-service.js';

export const campaignLeadsController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    method: 'POST',
    url: '/campaigns/:slug/leads',
    bodyLimit: 1024,
    config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
    schema: campaignLeadSignupSchema,
    handler: async (request, reply) => {
      const service = new CampaignLeadsService(app, {
        globalTraceId: request.id,
      });
      const { statusCode, body } = await service.registerLead(
        request.params.slug,
        request.body
      );
      return reply.code(statusCode).send(body);
    },
  });

  app.route({
    method: 'GET',
    url: '/backoffice/campaigns/:slug/leads.csv',
    preHandler: [jwtVerifyHook, adminHook],
    schema: campaignLeadsExportSchema,
    handler: async (request, reply) => {
      const { slug } = request.params;
      const service = new CampaignLeadsService(app, {
        globalTraceId: request.id,
      });
      const csv = await service.exportLeads(slug);
      return reply
        .header('Cache-Control', 'no-store')
        .header(
          'Content-Disposition',
          `attachment; filename="${slug}-leads.csv"`
        )
        .type('text/csv; charset=utf-8')
        .send(csv);
    },
  });
};
