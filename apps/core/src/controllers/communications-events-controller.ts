import { directMessageResult } from '@next/connectors/communications';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import z from 'zod';

import { validateInternalTokenAuthHook } from '@/hooks/validate-token.js';

const eventEnvelope = z.object({
  data: z.record(z.string(), z.unknown()),
  eventKey: z.string().min(1).max(128),
  eventType: z.string().min(1).max(128),
  occurredAt: z.iso.datetime({ offset: true }),
});

const directMessageStatusChange = directMessageResult.and(
  z.object({
    idempotencyKey: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/u),
  })
);

export type DirectMessageStatusChange = {
  data: z.infer<typeof directMessageStatusChange>;
  eventKey: string;
  occurredAt: Date;
};

type Options = {
  onDirectMessageStatusChange?: (
    event: DirectMessageStatusChange
  ) => Promise<void>;
};

export const communicationsEventsController: FastifyPluginAsyncZod<
  Options
> = async (app, options) => {
  app.post(
    '/internal/communications/events',
    {
      preHandler: validateInternalTokenAuthHook,
      schema: { body: eventEnvelope },
    },
    async (request, reply) => {
      const { data, eventKey, eventType, occurredAt } = request.body;

      if (eventType === 'communications.direct_message.status_change') {
        // here we can derive eventKey only with data fields, but i will keep eventKey bc other functions in future may need!
        const parsed = directMessageStatusChange.safeParse(data);
        if (!parsed.success) {
          return reply.badRequest('Invalid direct message status change');
        }
        await options.onDirectMessageStatusChange?.({
          data: parsed.data,
          eventKey,
          occurredAt: new Date(occurredAt),
        });
      }

      return { ok: true };
    }
  );
};
