import type { FastifyInstance } from 'fastify';

import type { Config } from '@/plugins/external/config.js';

import {
  campaignLeadCollection,
  hackTheFutureJobs,
  hackTheFutureRoutes,
} from './hack-the-future/index.js';

export type OptionalPluginJobs = typeof hackTheFutureJobs;

export function configureOptionalPlugins(
  config: Pick<Config, 'NODE_ENV' | 'COMMUNICATIONS_URL'>,
  env = process.env
) {
  const enabled = env.HACK_THE_FUTURE_ENABLED !== 'false';
  return {
    jobs:
      enabled && config.NODE_ENV === 'prod' && config.COMMUNICATIONS_URL
        ? hackTheFutureJobs
        : {},
    privateCollections: enabled ? [campaignLeadCollection] : [],
    async registerRoutes(app: FastifyInstance) {
      if (enabled) await app.register(hackTheFutureRoutes);
    },
  };
}
