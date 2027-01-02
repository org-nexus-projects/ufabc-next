import type { FastifyInstance } from 'fastify';

import { fastifyJwt } from '@fastify/jwt';
import { fastifyPlugin as fp } from 'fastify-plugin';

import {
  SESSION_TOKEN_TTL,
  STUDENT_SESSION_AUDIENCE,
  STUDENT_SESSION_TOKEN_TTL_SECONDS,
} from '@/constants.js';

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

    await app.register(fastifyJwt, {
      decoratorName: 'student',
      jwtSign: 'studentJwtSign',
      jwtVerify: 'studentJwtVerify',
      namespace: 'student',
      secret: app.config.STUDENT_JWT_SECRET,
      sign: { expiresIn: STUDENT_SESSION_TOKEN_TTL_SECONDS },
      verify: { allowedAud: STUDENT_SESSION_AUDIENCE },
    });

    app.log.info('[PLUGIN] JsonWebToken');
  } catch (error) {
    app.log.error({ error }, '[PLUGIN] error in JsonWebToken');
  }
}

export default fp(jwtAuth, { name: 'JsonWebToken' });
