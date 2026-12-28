import type { FastifyInstance } from 'fastify';

import { fastifyJwt } from '@fastify/jwt';
import { fastifyPlugin as fp } from 'fastify-plugin';

import { SESSION_TOKEN_TTL } from '@/constants.js';
import { jwtSigner } from '@/utils/jwt-signer.js';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    user: {
      _id: string;
      ra: number;
      confirmed: boolean;
      email: string;
      permissions: string[];
    };
  }
}

export async function jwtAuth(app: FastifyInstance) {
  try {
    await app.register(fastifyJwt, {
      secret: app.config.JWT_SECRET,
      sign: { expiresIn: SESSION_TOKEN_TTL },
    });
    jwtSigner.register(app.jwt);
    app.log.info('[PLUGIN] JsonWebToken');
  } catch (error) {
    app.log.error({ error }, '[PLUGIN] error in JsonWebToken');
  }
}

export default fp(jwtAuth, { name: 'JsonWebToken' });
