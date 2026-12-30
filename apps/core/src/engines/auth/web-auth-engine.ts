import type { FastifyRequest } from 'fastify';

import { Unauthenticated } from '@/errors/custom-errors.js';

import { AuthEngine } from './auth-engine.js';

export class WebAuthEngine extends AuthEngine {
  authenticate = async (request: FastifyRequest) => {
    try {
      await request.jwtVerify();
    } catch {
      throw new Unauthenticated();
    }
  };
}
