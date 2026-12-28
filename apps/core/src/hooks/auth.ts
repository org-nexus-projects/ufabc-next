import type { FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';

import { Forbidden, Unauthenticated } from '@/errors/custom-errors.js';

async function verifyJwt(request: FastifyRequest) {
  try {
    await request.jwtVerify();
  } catch {
    throw new Unauthenticated();
  }
}

export const requireAuth: preHandlerAsyncHookHandler = async (request) => {
  await verifyJwt(request);
};

export const requirePermission = (
  allowedPermissions: readonly string[]
): preHandlerAsyncHookHandler => {
  return async (request) => {
    await verifyJwt(request);

    const hasPermission = request.user.permissions.some((permission) =>
      allowedPermissions.includes(permission)
    );

    if (!hasPermission) {
      throw new Forbidden();
    }
  };
};
