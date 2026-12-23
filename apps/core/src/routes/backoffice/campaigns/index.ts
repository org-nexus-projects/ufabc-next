import type { FastifyPluginAsync } from 'fastify';

import { adminHook } from '@/hooks/admin.js';
import { CampaignLead, CAMPAIGN } from '@/models/CampaignLead.js';

const routes: FastifyPluginAsync = async (app) => {
  app.get(
    `/${CAMPAIGN}/leads.csv`,
    { preHandler: adminHook },
    async (_request, reply) => {
      const leads = await CampaignLead.find({ campaign: CAMPAIGN })
        .select('name whatsapp createdAt whatsappStatus')
        .sort({ _id: 1 })
        .lean();

      const rows = leads.map(
        ({ name, whatsapp, createdAt, whatsappStatus }) => {
          const csvName = /^\s*[=+\-@＝＋－＠]/u.test(name) ? `'${name}` : name;
          return `"${csvName.replaceAll('"', '""')}",${whatsapp},${createdAt.toISOString()},${whatsappStatus}`;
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
          'attachment; filename="hack-the-future-leads.csv"'
        )
        .type('text/csv; charset=utf-8')
        .send(csv);
    }
  );
};

export default routes;
