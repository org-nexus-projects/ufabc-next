import type { preHandlerAsyncHookHandler } from 'fastify';

import { StudentSessionDomain } from '@/domains/student-session-domain.js';
import { Unauthenticated } from '@/errors/custom-errors.js';

declare module 'fastify' {
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface FastifyRequest {
    student: {
      login: string;
      ra: string | null;
      provider: 'sigaa' | 'matricula' | 'moodle';
    };
  }
}

export const studentAuth: preHandlerAsyncHookHandler = async (request) => {
  const authorization = request.headers.authorization;

  if (authorization === undefined || !authorization.startsWith('Bearer ')) {
    throw new Unauthenticated();
  }

  const token = authorization.slice('Bearer '.length).trim();
  const claims = new StudentSessionDomain().verifyToken(token);

  if (claims === null) {
    throw new Unauthenticated();
  }

  request.student = {
    login: claims.sub,
    provider: claims.src,
    ra: claims.ra,
  };
};
