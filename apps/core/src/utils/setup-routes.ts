import type { FastifyInstance } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

type Routes = Array<FastifyPluginAsyncZod>;

export async function setupRoutes(app: FastifyInstance, routes: Routes) {
  await app.register(
    async (v2App) => {
      for (const controller of routes) {
        await controller(v2App, {});
      }
    },
    { prefix: '/v2' }
  );
}
