import type { FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';

import { AppContext } from '@/utils/context.js';

declare module 'fastify' {
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface FastifyRequest {
    context: AppContext;
  }
}

export default fp(
  (app: FastifyInstance) => {
    app.decorateRequest('context');

    app.addHook('onRequest', (request, _reply, done) => {
      request.context = new AppContext(request.id);
      done();
    });
  },
  { name: 'context' }
);
