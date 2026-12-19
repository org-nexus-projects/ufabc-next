import { directMessageResult } from '@next/connectors/communications';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import z from 'zod';

import { validateInternalTokenAuthHook } from '@/hooks/validate-token.js';
import authenticateRoutes from '@/routes/autohooks.js';

import backofficeRoutes from './backoffice-routes.js';
import { applyReceipt } from './jobs.js';
import publicRoutes from './public-routes.js';

export { hackTheFutureJobs } from './jobs.js';
export { campaignLeadCollection } from './model.js';

export async function hackTheFutureRoutes(
  app: Parameters<FastifyPluginAsyncZod>[0]
) {
  app.post(
    '/internal/campaigns/hack-the-future/whatsapp',
    {
      preHandler: validateInternalTokenAuthHook,
      schema: {
        body: z.object({
          idempotencyKey: z
            .string()
            .regex(/^shirt-confirmation-[a-f0-9]{24}$/u),
          result: directMessageResult,
        }),
      },
    },
    async (request, reply) => {
      const { idempotencyKey, result } = request.body;
      const applied = await applyReceipt(
        idempotencyKey.slice('shirt-confirmation-'.length),
        result
      );
      if (!applied) {
        return await reply.code(409).send({ ok: false });
      }
      return { ok: true };
    }
  );
  await app.register(publicRoutes, { prefix: '/public/campaigns' });
  await app.register(
    async (backoffice) => {
      await authenticateRoutes(backoffice);
      await backoffice.register(backofficeRoutes);
    },
    { prefix: '/backoffice/campaigns' }
  );
}
