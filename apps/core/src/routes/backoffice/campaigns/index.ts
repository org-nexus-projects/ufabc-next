import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import z from 'zod';

import { adminHook } from '@/hooks/admin.js';
import { Campaign, campaignSlugPattern } from '@/models/Campaign.js';
import { CampaignLead } from '@/models/CampaignLead.js';

const routes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/:campaign/leads.csv',
    {
      preHandler: adminHook,
      schema: {
        params: z.object({ campaign: z.string().regex(campaignSlugPattern) }),
      },
    },
    async (request, reply) => {
      const { campaign } = request.params;
      if (!(await Campaign.exists({ slug: campaign })))
        return await reply.notFound('Campanha não encontrada.');

      const leads = await CampaignLead.find({ campaign })
        .select('name whatsapp createdAt confirmationStatus')
        .sort({ _id: 1 })
        .lean();

      const rows = leads.map(
        ({ name, whatsapp, createdAt, confirmationStatus }) => {
          const csvName = /^\s*[=+\-@＝＋－＠]/u.test(name) ? `'${name}` : name;
          return `"${csvName.replaceAll('"', '""')}",${whatsapp},${createdAt.toISOString()},${confirmationStatus}`;
        }
      );
      const csv = [
        '\uFEFFNome,WhatsApp,Inscrição (UTC),Status WhatsApp',
        ...rows,
        '',
      ].join('\r\n');

      return reply
        .header('Cache-Control', 'no-store')
        .header(
          'Content-Disposition',
          `attachment; filename="${campaign}-leads.csv"`
        )
        .type('text/csv; charset=utf-8')
        .send(csv);
    }
  );
};

export default routes;
