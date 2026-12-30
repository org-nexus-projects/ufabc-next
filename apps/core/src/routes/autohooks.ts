import type { FastifyInstance } from 'fastify';

const PUBLIC_ROUTES = [
  '/public',
  '/login',
  '/backoffice/token',
  '/entities/components',
  '/public/stats/components',
  '/help/form',
  '/v2/users/recover',
  '/v2/auth/whatsapp-token',
];

const EXTENSION_ROUTES = ['/histories', '/components'];

const STUDENT_AUTH_ROUTES = ['/entities/students'];

const isPublicRoute = (url: string): boolean => {
  return PUBLIC_ROUTES.some((route) => url.startsWith(route));
};

const isExtensionRoute = (url: string) => {
  return EXTENSION_ROUTES.some((route) => url.startsWith(route));
};

export default async function (app: FastifyInstance) {
  app.decorateRequest('sessionId');
  app.addHook('onRequest', async (request, reply) => {
    const isPublic = isPublicRoute(request.url);
    const isExtension = isExtensionRoute(request.url);
    const isStudentAuth = STUDENT_AUTH_ROUTES.some((route) =>
      request.url.startsWith(route)
    );

    if (isPublic || isStudentAuth) {
      return;
    }

    // Handle extension routes with session check
    if (isExtension) {
      try {
        await request.isStudent(reply);
        request.sessionId = request.headers['session-id'] as string | undefined;
        return;
      } catch (error) {
        return reply.unauthorized('Missing token');
      }
    }

    try {
      await request.jwtVerify();
    } catch (error) {
      return reply.unauthorized(
        'You must be authenticated to access this route'
      );
    }
  });
}
