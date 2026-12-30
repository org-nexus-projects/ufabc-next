import type { FastifyRequest } from 'fastify';

import { Config } from '@/config.js';
import { InvalidInternalToken } from '@/errors/custom-errors.js';

import { RequestAuthEngine } from './auth-engine.js';

export class InternalTokenAuthEngine extends RequestAuthEngine {
  authenticate = (request: FastifyRequest) => {
    const internalToken = request.headers['x-internal-token'];

    if (
      typeof internalToken !== 'string' ||
      internalToken !== Config.INTERNAL_TOKEN
    ) {
      request.log.warn(
        { ip: request.ip },
        'Invalid or missing x-internal-token header'
      );
      throw new InvalidInternalToken();
    }

    return Promise.resolve();
  };
}
