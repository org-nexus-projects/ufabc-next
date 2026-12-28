import type { preHandlerAsyncHookHandler } from 'fastify';

import { Unauthenticated } from '@/errors/custom-errors.js';

export const jwtVerifyHook: preHandlerAsyncHookHandler = async (request) => {
  try {
    await request.jwtVerify();
  } catch {
    throw new Unauthenticated();
  }
};
