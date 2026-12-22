import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import authenticateRoutes from '@/routes/autohooks.js';

import backofficeRoutes from './backoffice-routes.js';
import publicRoutes from './public-routes.js';

export { applyDirectMessageStatusChange } from './confirmation-events.js';
export { hackTheFutureJobs } from './jobs.js';
export { campaignLeadCollection } from './model.js';

export async function hackTheFutureRoutes(
  app: Parameters<FastifyPluginAsyncZod>[0]
) {
  await app.register(publicRoutes, { prefix: '/public/campaigns' });
  await app.register(
    async (backoffice) => {
      await authenticateRoutes(backoffice);
      await backoffice.register(backofficeRoutes);
    },
    { prefix: '/backoffice/campaigns' }
  );
}
