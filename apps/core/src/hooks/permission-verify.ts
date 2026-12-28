import type { preHandlerAsyncHookHandler } from 'fastify';

import { Forbidden, Unauthenticated } from '@/errors/custom-errors.js';

export const permissionVerifyHook = (
  allowedPermissions: readonly string[]
): preHandlerAsyncHookHandler => {
  return async (request) => {
    try {
      await request.jwtVerify();
    } catch {
      throw new Unauthenticated();
    }

    const hasPermission = request.user.permissions.some((permission) =>
      allowedPermissions.includes(permission)
    );

    if (!hasPermission) {
      throw new Forbidden();
    }
  };
};
