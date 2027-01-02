import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { statePayloadType } from '@/plugins/external/oauth2.js';
import {
  googleCallbackQuerySchema,
  googleLoginQuerySchema,
} from '@/schemas/v2/google-login.js';
import { GoogleLoginService } from '@/services/google-login-service.js';

type OAuthFailure = {
  payload: unknown;
  statusCode?: number;
};

function getOAuthFailure(error: unknown): OAuthFailure | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }

  const data = (error as { data?: unknown }).data;
  if (typeof data !== 'object' || data === null) {
    return null;
  }

  const payload = (data as { payload?: unknown }).payload;
  if (payload === undefined) {
    return null;
  }

  const response = (data as { res?: { statusCode?: unknown } }).res;
  const statusCode =
    typeof response?.statusCode === 'number'
      ? response.statusCode
      : undefined;

  return { payload, statusCode };
}

export const loginController: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/google',
    { schema: { querystring: googleLoginQuerySchema } },
    async function (request, reply) {
      const validatedURI = await this.google.generateAuthorizationUri(
        request,
        reply
      );
      const redirectURL = new URL(validatedURI);
      redirectURL.searchParams.append('prompt', 'select_account');
      redirectURL.searchParams.append('hd', 'ufabc.edu.br');

      app.log.debug(
        {
          port: request.hostname,
          query: redirectURL.search.split('&'),
          url: redirectURL.hostname,
        },
        '[OAUTH] start'
      );
      return reply.redirect(redirectURL.href);
    }
  );

  app.get(
    '/google/callback',
    { schema: { querystring: googleCallbackQuerySchema } },
    async function (request, reply) {
      try {
        const { requesterKey, linkToken, redirectTarget } = JSON.parse(
          Buffer.from(request.query.state, 'base64url').toString()
        ) as statePayloadType;
        const googleLoginService = new GoogleLoginService(
          request.context,
          app.jwt
        );

        let linkedUserId: string | null = null;
        if (linkToken) {
          linkedUserId =
            googleLoginService.readGoogleLinkUserId(linkToken);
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
        const oauthUser = await googleLoginService.getUserDetails(
          token.access_token
        );

        if (!googleLoginService.isAllowedEmail(oauthUser.email)) {
          return reply.forbidden(
            'Apenas e-mails com ufabc.edu.br são permitidos'
          );
        }

        const user = await googleLoginService.createOrLogin(
          oauthUser,
          linkedUserId
        );
        request.log.info(
          {
            _id: user._id,
            confirmed: user.confirmed,
            redirectTarget,
            requesterKey,
          },
          'user logged successfully'
        );
        const redirectURL = googleLoginService.buildRedirectUrl({
          redirectTarget,
          requesterKey,
          user,
        });

        return reply.redirect(redirectURL.href);
      } catch (error: unknown) {
        const oauthFailure = getOAuthFailure(error);
        if (oauthFailure !== null) {
          request.log.error(
            {
              error: oauthFailure.payload,
              statusCode: oauthFailure.statusCode,
            },
            'Error in oauth2'
          );
          return reply
            .status(oauthFailure.statusCode ?? 400)
            .send(oauthFailure.payload);
        }

        request.log.error(
          {
            errorMessage:
              error instanceof Error ? error.message : 'unknown error',
            errorName: error instanceof Error ? error.name : typeof error,
          },
          'Google login failed'
        );
        return reply.internalServerError(
          'Algo de errado aconteceu no seu login, tente novamente'
        );
      }
    }
  );
};
