import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { SessionDomain } from '@/domains/session-domain.js';
import { UserModel } from '@/models/User.js';

const plugin: FastifyPluginAsyncZod = async (app) => {
  if (app.config.NODE_ENV === 'dev') {
    app.post(
      '/token',
      {
        schema: {
          body: z.object({
            email: z.string().email(),
          }),
        },
      },
      async (request, reply) => {
        const { email } = request.body;
        const isValid = app.config.BACKOFFICE_EMAILS?.includes(email);

        if (!isValid) {
          return reply.badRequest();
        }

        const user = await UserModel.findOne({
          email,
        });

        if (!user) {
          return reply.badRequest('User not found');
        }

        const token = new SessionDomain(app.jwt).createToken(user, '2h');

        return {
          token,
        };
      }
    );
  }
};

export default plugin;
