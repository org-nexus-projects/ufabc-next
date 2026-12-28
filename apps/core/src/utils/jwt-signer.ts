import type { FastifyInstance } from 'fastify';

import { ProcessSingleton } from '@/utils/process-singleton.js';

export const jwtSigner = new ProcessSingleton<FastifyInstance['jwt']>(
  'jwt-signer'
);
