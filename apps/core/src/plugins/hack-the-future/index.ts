import type { FastifyPluginAsync } from 'fastify';

import authenticateRoutes from '@/routes/autohooks.js';

import backofficeRoutes from './backoffice-routes.js';
import publicRoutes from './public-routes.js';

export { hackTheFutureJobs } from './jobs.js';
export { campaignLeadCollection } from './model.js';

export const hackTheFutureRoutes: FastifyPluginAsync = async (app) => {
  await app.register(publicRoutes, { prefix: '/public/campaigns' });
  await app.register(
    async (backoffice) => {
      await authenticateRoutes(backoffice);
      await backoffice.register(backofficeRoutes);
    },
    { prefix: '/backoffice/campaigns' }
  );
};
