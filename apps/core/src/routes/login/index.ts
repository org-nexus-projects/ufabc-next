import type { Token } from '@fastify/oauth2';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { ofetch } from 'ofetch';

import { UFABC_EMAIL_DOMAINS } from '@/constants.js';
import { UserModel, type User } from '@/models/User.js';
import { statePayloadType } from '@/plugins/external/oauth2.js';
import {
  googleCallbackSchema,
  type LegacyGoogleUser,
} from '@/schemas/login.js';
import { escapeRegex } from '@/utils/escape-regex.js';
import { AccountTokenDomain } from '@/domains/account-token-domain.js';
import { AuthFactory } from '@/engines/auth-factory.js';

type RequesterUrls = {
  next: string;
  nextLocal: string;
  cronos: string;
};

export const plugin: FastifyPluginAsyncZod = async (app) => {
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
        const { requesterKey, linkToken, redirectTarget } = JSON.parse(
          Buffer.from(request.query.state, 'base64url').toString()
        ) as statePayloadType;

        let linkedUserId: string | null = null;
        if (linkToken) {
          linkedUserId = new AccountTokenDomain().readGoogleLinkUserId(
            linkToken
          );
          if (!linkedUserId) {
            return reply.badRequest(
              'Link inválido ou expirado. Solicite um novo link e tente novamente.'
            );
          }
        }

        const { token } =
          await this.google.getAccessTokenFromAuthorizationCodeFlow(
            request,
            reply
          );
        const oauthUser = await getUserDetails(token, request.log);

        const BYPASS_EMAILS = ['nexusterceiros@gmail.com'];
        if (
          !UFABC_EMAIL_DOMAINS.includes(oauthUser.email.split('@')[1]) &&
          !BYPASS_EMAILS.includes(oauthUser.email)
        ) {
          return reply.forbidden(
            'Apenas e-mails com ufabc.edu.br são permitidos'
          );
        }

        const user = await createOrLogin(oauthUser, linkedUserId, request.log);
        request.log.info(
          {
            _id: user._id,
            requesterKey,
            redirectTarget,
            confirmed: user.confirmed,
          },
          'user logged successfully'
        );
        const jwtToken = new AuthFactory(request.context, app.jwt)
          .getEngine('web')
          .issueToken(user);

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

async function findLoginUser(
  oauthUser: User['oauth'],
  linkedUserId: string | null
) {
  if (linkedUserId) {
    const linkedUser = await UserModel.findById(linkedUserId);
    if (linkedUser) {
      return linkedUser;
    }
  }

  if (!oauthUser?.email) {
    return null;
  }

  const user = await UserModel.findOne({
    email: oauthUser.email,
    confirmed: true,
  });
  if (user) {
    return user;
  }

  const login = escapeRegex(oauthUser.email.split('@')[0]);
  return await UserModel.findOne({
    email: new RegExp(`^${login}@aluno\\.ufabc\\.edu\\.br$`, 'i'),
    confirmed: true,
  });
}

async function createOrLogin(
  oauthUser: User['oauth'],
  linkedUserId: string | null,
  logger: any
) {
  try {
    let user = await findLoginUser(oauthUser, linkedUserId);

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
    return user.toJSON();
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
