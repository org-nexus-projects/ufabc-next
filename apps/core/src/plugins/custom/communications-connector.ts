import { CommunicationsConnector } from '@next/connectors/communications';
import type { FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';

declare module 'fastify' {
  interface FastifyInstance {
    createCommunicationsConnector(
      globalTraceId?: string
    ): CommunicationsConnector;
  }
}

export default fp(
  async (app: FastifyInstance) => {
    app.decorate(
      'createCommunicationsConnector',
      (globalTraceId?: string) =>
        new CommunicationsConnector(app.config, globalTraceId)
    );
  },
  { name: 'communications-connector', dependencies: ['config'] }
);
