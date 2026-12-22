import type { FastifyInstance } from 'fastify';

import { communicationsEventsController } from '@/controllers/communications-events-controller.js';

import {
  applyDirectMessageStatusChange,
  campaignLeadCollection,
  hackTheFutureJobs,
  hackTheFutureRoutes,
} from './hack-the-future/index.js';

export type OptionalPluginJobs = typeof hackTheFutureJobs;

export function configureOptionalPlugins(env = process.env) {
  const enabled = env.HACK_THE_FUTURE_ENABLED !== 'false';
  return {
    jobs: enabled ? hackTheFutureJobs : {},
    privateCollections: enabled ? [campaignLeadCollection] : [],
    async registerRoutes(app: FastifyInstance) {
      await app.register(communicationsEventsController, {
        onDirectMessageStatusChange: enabled
          ? applyDirectMessageStatusChange
          : undefined,
      });
      if (enabled) await app.register(hackTheFutureRoutes);
    },
  };
}
