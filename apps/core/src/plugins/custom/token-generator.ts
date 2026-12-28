import type { FastifyInstance } from 'fastify';

import { fastifyPlugin as fp } from 'fastify-plugin';

import { verifyToken } from '@/utils/token.js';

declare module 'fastify' {
  export interface FastifyInstance {
    verifyToken: typeof verifyToken;
  }
}

export default fp(
  async (app: FastifyInstance) => {
    app.decorate('verifyToken', verifyToken);

    app.log.info('[PLUGIN] registered tokens plugin');
  },
  {
    name: 'token-generator',
  }
);
