import type { preHandlerAsyncHookHandler } from 'fastify';

import type { RequestAuthFlow } from '@/engines/auth-factory.js';
import { AuthFactory } from '@/engines/auth-factory.js';
import { Forbidden } from '@/errors/custom-errors.js';

function createAuthHook(flow: RequestAuthFlow): preHandlerAsyncHookHandler {
  return async (request) => {
    const authFactory = new AuthFactory(request.context, request.server.jwt);
    const authEngine = authFactory.getEngine(flow);
    await authEngine.authenticate(request);
  };
}

export const requireAuth = createAuthHook('web');
export const studentAuth = createAuthHook('student');
export const validateInternalTokenAuthHook = createAuthHook('internal-token');
export const parserWebhookAuth = createAuthHook('parser-webhook');

export function requirePermission(
  allowedPermissions: readonly string[]
): preHandlerAsyncHookHandler {
  return async (request) => {
    const authFactory = new AuthFactory(request.context, request.server.jwt);
    const authEngine = authFactory.getEngine('web');
    await authEngine.authenticate(request);

    const hasPermission = request.user.permissions.some((permission) =>
      allowedPermissions.includes(permission)
    );

    if (!hasPermission) {
      throw new Forbidden();
    }
  };
}
