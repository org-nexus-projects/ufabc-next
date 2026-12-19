import type { Token } from '@fastify/oauth2';
import type { FastifyPluginAsyncZodOpenApi } from 'fastify-zod-openapi';

import { Types, type QueryFilter as FilterQuery } from 'mongoose';
import { ofetch } from 'ofetch';

import { type UserDocument, UserModel, type User } from '@/models/User.js';
import { StudentService } from '@/services/student-service.js';
import { statePayloadType } from '@/plugins/external/oauth2.js';
import {
  googleCallbackSchema,
  type LegacyGoogleUser,
} from '@/schemas/login.js';

type RequesterUrls = {
  next: string;
  nextLocal: string;
  cronos: string;
};

export const plugin: FastifyPluginAsyncZodOpenApi = async (app) => {
  app.get('/google', async function (request, reply) {
    const validatedURI = await this.google.generateAuthorizationUri(
      request,
      reply
    );
    const redirectURL = new URL(validatedURI);
    redirectURL.searchParams.append('prompt', 'select_account');
    redirectURL.searchParams.append('hd', 'ufabc.edu.br');

    app.log.debug(
      {
        url: redirectURL.hostname,
        query: redirectURL.search.split('&'),
        port: request.hostname,
      },
      '[OAUTH] start'
    );
    return reply.redirect(redirectURL.href);
  });

  app.get(
    '/google/callback',
    { schema: googleCallbackSchema },
    async function (request, reply) {
      try {
        const { requesterKey, userId, redirectTarget } = JSON.parse(
          Buffer.from(request.query.state, 'base64url').toString()
        ) as statePayloadType;
        const { token } =
          await this.google.getAccessTokenFromAuthorizationCodeFlow(
            request,
            reply
          );
        const oauthUser = await getUserDetails(token, request.log);

        const BYPASS_EMAILS = ['nexusterceiros@gmail.com'];
        if (
          !oauthUser.email.endsWith('ufabc.edu.br') &&
          !BYPASS_EMAILS.includes(oauthUser.email)
        ) {
          return reply.forbidden(
            'Apenas e-mails com ufabc.edu.br são permitidos'
          );
        }

        const user = await createOrLogin(oauthUser, userId, request.log);
        try {
          const parserStudent = await app
            .createUfabcParserConnector(request.id)
            .getStudentByEmail(user.email ?? oauthUser.email!);
          const currentRa = Number(parserStudent?.ra);
          if (parserStudent && Number.isSafeInteger(currentRa) && currentRa > 0) {
            const studentService = new StudentService(app, {
              globalTraceId: request.id,
            });
            const result = await studentService.syncUserRa(user, currentRa);
            if (result?.status === 'conflict') {
              request.log.warn(
                { userId: user._id, ra: currentRa },
                'RA update blocked during login'
              );
            }
          }
        } catch (error) {
          request.log.warn(
            { error, userId: user._id },
            'Could not refresh the user RA from ufabc-parser during login'
          );
        }
        request.log.info(
          {
            email: user.email,
            _id: user._id,
          },
          'user logged successfully'
        );
        const jwtToken = this.jwt.sign({
          _id: user._id,
          ra: user.ra,
          confirmed: user.confirmed,
          email: user.email,
          permissions: user.permissions,
        });

        const requesterUrls: RequesterUrls = {
          next: app.config.WEB_URL,
          nextLocal: 'http://localhost:3000',
          cronos: app.config.CRONOS_URL,
        };

        const redirectURL = buildRedirectURL({
          requesterKey,
          redirectTarget,
          jwtToken,
          isUserConfirmed: user.confirmed,
          requesterUrls,
        });

        return reply.redirect(redirectURL.href);
      } catch (error: any) {
        if (error?.data?.payload) {
          reply.log.error(
            {
              error: error.data.payload,
              statusCode: error?.data?.res?.statusCode,
            },
            'Error in oauth2'
          );
          return error.data.payload;
        }

        // Unknwon (probably db) error
        request.log.error(error, 'deu merda severa');
        return reply.internalServerError(
          'Algo de errado aconteceu no seu login, tente novamente'
        );
      }
    }
  );
};

async function getUserDetails(token: Token, logger: any) {
  const headers = new Headers();
  headers.append('Authorization', `Bearer ${token.access_token}`);

  const user = await ofetch<LegacyGoogleUser>(
    'https://www.googleapis.com/plus/v1/people/me',
    {
      headers,
    }
  );
  logger.info(user, {
    msg: 'Google User',
  });

  const email = user.emails[0].value;

  if (!user.id) {
    throw new Error('Missing GoogleId');
  }

  return {
    email,
    emailGoogle: email,
    google: user.id,
    emailFacebook: null,
    facebook: null,
    picture: null,
  };
}

async function createOrLogin(
  oauthUser: User['oauth'],
  userId: string,
  logger: any
) {
  try {
    const findUserQuery: FilterQuery<UserDocument>[] = [];

    if (oauthUser?.email) {
      findUserQuery.push({ email: oauthUser.email, confirmed: true });
    }

    // Add user ID if provided and valid
    if (userId && userId !== 'undefined') {
      try {
        findUserQuery.push({ _id: new Types.ObjectId(userId) });
      } catch (error) {
        logger.warn('Invalid user ID provided', { userId });
      }
    }

    // Find existing user or create a new one
    let user =
      findUserQuery.length > 0
        ? await UserModel.findOne({ $or: findUserQuery })
        : null;

    if (!user && oauthUser?.email) {
      const login = oauthUser.email.split('@')[0];
      user = await UserModel.findOne({
        email: new RegExp(`^${login}@aluno\\.ufabc\\.edu\\.br$`, 'i'),
        confirmed: true,
      });
    }

    // If no user found, create a new one
    if (!user) {
      const ttlHours = 1;
      const userExpireTime = Date.now() + ttlHours * 60 * 60 * 1000;
      const expiresAt = new Date(userExpireTime);
      user = new UserModel({
        active: true,
        oauth: {
          google: oauthUser?.google,
          emailGoogle: oauthUser?.emailGoogle,
          email: oauthUser?.email,
          facebook: oauthUser?.facebook,
          emailFacebook: oauthUser?.emailFacebook,
        },
        expiresAt,
      });
    } else {
      // Update existing user's OAuth information
      user.set({
        active: true,
        oauth: {
          ...user.oauth,
          google: user.oauth?.google || oauthUser?.google,
          emailGoogle: user.oauth?.emailGoogle || oauthUser?.emailGoogle,
          email: user.oauth?.email || oauthUser?.email,
          facebook: user.oauth?.facebook || oauthUser?.facebook,
          emailFacebook: user.oauth?.emailFacebook || oauthUser?.emailFacebook,
        },
      });
    }

    // Log user information
    logger.info({ user: user.toJSON(), msg: 'User before save' });

    // Save the user
    await user.save();

    // Return user data
    return user;
  } catch (error) {
    logger.error({ error, oauthUser }, 'Error in createOrLogin');
    throw error;
  }
}

function buildRedirectURL({
  requesterKey,
  redirectTarget,
  jwtToken,
  isUserConfirmed,
  requesterUrls,
}: {
  requesterKey: 'ufabc-next' | 'ufabc-cronos';
  redirectTarget?: 'web' | 'web-local';
  jwtToken: string;
  isUserConfirmed: boolean;
  requesterUrls: RequesterUrls;
}) {
  const { baseUrl, path, params } =
    requesterKey === 'ufabc-cronos'
      ? getUfabcCronosRedirect({ jwtToken, isUserConfirmed, requesterUrls })
      : getUfabcNextRedirect({ jwtToken, redirectTarget, requesterUrls });

  const redirectURL = new URL(path, baseUrl);

  for (const [key, value] of Object.entries(params)) {
    redirectURL.searchParams.set(key, value);
  }

  return redirectURL;
}

function getUfabcCronosRedirect({
  jwtToken,
  isUserConfirmed,
  requesterUrls,
}: {
  jwtToken: string;
  isUserConfirmed: boolean;
  requesterUrls: RequesterUrls;
}) {
  if (isUserConfirmed) {
    return {
      baseUrl: requesterUrls.cronos,
      path: '/',
      params: { token: jwtToken },
    };
  }

  // If a user logs in through Cronos without a UFABC Next account,
  // redirect to UFABC Next signup with an advisory message.
  return {
    baseUrl: requesterUrls.next,
    path: '/signup',
    params: { advice: 'true' },
  };
}

function getUfabcNextRedirect({
  jwtToken,
  redirectTarget,
  requesterUrls,
}: {
  jwtToken: string;
  redirectTarget?: 'web' | 'web-local';
  requesterUrls: RequesterUrls;
}) {
  return {
    baseUrl:
      redirectTarget === 'web-local'
        ? requesterUrls.nextLocal
        : requesterUrls.next,
    path: '/login',
    params: { token: jwtToken },
  };
}

export default plugin;
