import type { FastifyInstance, FastifyRequest } from 'fastify';

import type { AppContext } from '@/utils/context.js';

export type AuthJwt = FastifyInstance['jwt'];

export abstract class AuthEngine {
  protected readonly context: AppContext;
  protected readonly jwt: AuthJwt;

  constructor(context: AppContext, jwt: AuthJwt) {
    this.context = context;
    this.jwt = jwt;
  }
}

export abstract class RequestAuthEngine extends AuthEngine {
  abstract authenticate(request: FastifyRequest): Promise<void>;
}
