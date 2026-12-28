import { currentQuad } from '@next/utils';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES } from '@/constants.js';
import { validateInternalTokenAuthHook } from '@/hooks/validate-token.js';
import { StudentModel } from '@/models/Student.js';
import { UserModel } from '@/models/User.js';
import type { Auth } from '@/schemas/auth.js';
import {
  confirmationTokenSchema,
  confirmUserSchema,
  createGoogleLinkSchema,
  deactivateUserSchema,
  resendEmailSchema,
} from '@/schemas/user.js';
import { AccountTokenDomain } from '@/domains/account-token-domain.js';
import { maskEmail } from '@/utils/mask-email.js';
import { SessionDomain } from '@/domains/session-domain.js';

const plugin: FastifyPluginAsyncZod = async (app) => {
  const usersCache = app.cache<Auth>();
  app.get('/info', async (request, reply) => {
    const cachedResponse = usersCache.get(`user:info:${request.user._id}`);
    if (cachedResponse) {
      return cachedResponse;
    }

    const user = await UserModel.findById(request.user._id);
    if (!user) {
      return reply.badRequest('User not found');
    }

    const season = currentQuad();
    const isUserSynced = await StudentModel.exists({
      ra: user.ra,
      season,
    });

    let email = user.email;
    if (email && !user.confirmed) {
      email = maskEmail(email);
    }

    const userInfo = {
      _id: user._id.toString(),
      ra: user.ra,
      active: user.active,
      confirmed: user.confirmed,
      createdAt: user._id.getTimestamp(),
      oauth: user.oauth,
      email,
      permissions: user.permissions,
      isSynced: !!isUserSynced,
    };

    usersCache.set(`user:info:${request.user._id}`, userInfo);

    return userInfo;
  });
  app.get(
    '/validate/:ra',
    { preHandler: [validateInternalTokenAuthHook] },
    async (request, reply) => {
      const { ra } = request.params as { ra: string };
      const raNumber = Number.parseInt(ra);
      const user = await UserModel.findOne({ ra: raNumber });
      if (!user) {
        return reply.badRequest('User not found');
      }

      const userInfo = {
        ra: user.ra,
        active: user.active,
        confirmed: user.confirmed,
      };

      return userInfo;
    }
  );

  app.post(
    '/google-link',
    { schema: createGoogleLinkSchema },
    async (request) => {
      return {
        linkToken: new AccountTokenDomain().createGoogleLinkToken(
          request.user._id
        ),
      };
    }
  );

  app.post('/resend', { schema: resendEmailSchema }, async (request, reply) => {
    const user = await UserModel.findOne({
      _id: request.user._id,
      active: true,
      confirmed: false,
    });

    if (!user?.email) {
      return reply.notFound('User Not Found');
    }

    const queueConnector = new QueueConnector(request.context);
    await queueConnector.dispatch(JOB_NAMES.SEND_EMAIL, {
      email: user.email,
      kind: 'Confirmation',
      userId: user._id.toString(),
    });

    return { message: 'E-mail enviado com sucesso' };
  });

  app.post(
    '/confirm',
    { schema: confirmUserSchema },
    async (request, reply) => {
      const { token } = request.body;
      const notConfirmedUser = app.verifyToken(token);

      if (!notConfirmedUser) {
        return reply.badRequest('Invalid token');
      }
      const confirmation = confirmationTokenSchema.safeParse(
        JSON.parse(notConfirmedUser)
      );
      if (!confirmation.success) {
        return reply.badRequest('Invalid token');
      }

      const user = await UserModel.findOne({
        email: confirmation.data.email,
      });
      if (!user) {
        return reply.notFound('User not found');
      }

      user.confirmed = true;
      user.expiresAt = null;

      const confirmedUser = await user.save();

      const jwtToken = new SessionDomain().createToken(confirmedUser);

      return {
        token: jwtToken,
      };
    }
  );

  app.delete(
    '/remove',
    { schema: deactivateUserSchema },
    async ({ user }, reply) => {
      const currentUser = await UserModel.findById(user._id);

      if (!currentUser) {
        return reply.notFound('User not found');
      }

      currentUser.active = false;
      await currentUser.save();

      return {
        message: 'Foi bom te ter aqui =)',
      };
    }
  );
};

export default plugin;
