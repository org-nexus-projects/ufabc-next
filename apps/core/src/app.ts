import dbPlugin from '@next/db/client';
import type { DatabaseModels } from '@next/db/models';
import { JobManager } from '@next/queues/manager';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import type { Mongoose } from 'mongoose';

import { authSessionController } from './controllers/auth-session-controller.js';
import { backofficeController } from './controllers/backoffice-controller.js';
import { commentsController } from './controllers/comments-controller.js';
import { subjectsController } from './controllers/subjects-controller.js';
import { teachersController } from './controllers/teachers-controller.js';
import { coursesController } from './controllers/courses-controller.js';
import { enrollmentsController } from './controllers/enrollments-controller.js';
import { usersController } from './controllers/users-controller.js';
import { archivesController } from './controllers/archives-controller.js';
import { authenticationController } from './controllers/authentication-controller.js';
import { componentPlansController } from './controllers/component-plans-controller.js';
import { componentsController } from './controllers/components-controller.js';
import { helpController } from './controllers/help-controller.js';
import { historiesController } from './controllers/histories-controller.js';
import { loginController } from './controllers/login-controller.js';
import { studentsController } from './controllers/students-controller.js';
import { teacherSummaryController } from './controllers/teacher-summary-controller.js';
import { ufabcParserWebhookController } from './controllers/ufabc-parser-webhook-controller.js';
import { closeDatabase } from './db/client.js';
import { jobRegistry } from './jobs/registry.js';
import { authenticateBoard } from './middlewares/board-authenticate.js';
import configPlugin from './middlewares/config.js';
import contextPlugin from './middlewares/context.js';
import cookiePlugin from './middlewares/cookie.js';
import corsPlugin from './middlewares/cors.js';
import errorHandlerPlugin from './middlewares/error-handler.js';
import jwtPlugin from './middlewares/jwt.js';
import memoryCachePlugin from './middlewares/memory-cache.js';
import memoryMonitorPlugin from './middlewares/memory-monitor.js';
import multipartPlugin from './middlewares/multipart.js';
import oauth2Plugin from './middlewares/oauth2.js';
import rateLimitPlugin, {
  autoConfig as rateLimitConfig,
} from './middlewares/rate-limit.js';
import redisPlugin from './middlewares/redis.js';
import requestContextPlugin from './middlewares/request-context.js';
import sensiblePlugin from './middlewares/sensible.js';
import swaggerPlugin from './middlewares/swagger.js';
import testUtilsPlugin from './middlewares/test-utils.js';
import tokenGeneratorPlugin from './middlewares/token-generator.js';
import tracingPlugin from './middlewares/tracing.js';
import zodPlugin from './middlewares/zod.js';
import { jobManager } from './utils/job-manager.js';
import { setupRoutes } from './utils/setup-routes.js';

declare module 'fastify' {
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface FastifyInstance {
    db: DatabaseModels;
    rawMongoose: Mongoose;
  }
}

const routes = [
  authSessionController,
  commentsController,
  subjectsController,
  teachersController,
  coursesController,
  enrollmentsController,
  usersController,
  componentsController,
  archivesController,
  componentPlansController,
  studentsController,
  ufabcParserWebhookController,
  authenticationController,
  teacherSummaryController,
  helpController,
  historiesController,
];

export async function buildApp(
  app: FastifyInstance,
  _opts: FastifyServerOptions = {}
) {
  await app.register(configPlugin);
  await app.register(cookiePlugin);
  await app.register(corsPlugin);
  await app.register(jwtPlugin);
  await app.register(multipartPlugin);
  await app.register(oauth2Plugin);
  await app.register(rateLimitPlugin, rateLimitConfig(app));
  await app.register(requestContextPlugin);
  await app.register(sensiblePlugin);
  await app.register(swaggerPlugin);
  await app.register(zodPlugin);
  await app.register(contextPlugin);
  await app.register(memoryCachePlugin);
  await app.register(tokenGeneratorPlugin);
  await app.register(tracingPlugin);

  await app.register(redisPlugin);
  await app.register(dbPlugin, { config: app.config });
  app.addHook('onClose', closeDatabase);

  await app.register(memoryMonitorPlugin);

  app.setSchemaErrorFormatter((errors, dataVar) => {
    let message = `${dataVar}:`;
    for (const error of errors) {
      if (error.instancePath && error.keyword) {
        message += ` ${error.instancePath} ${error.keyword}`;
      }
    }

    return new Error(message);
  });

  await app.register(errorHandlerPlugin);

  await setupRoutes(app, routes);
  await app.register(loginController, { prefix: '/login' });
  await app.register(backofficeController, { prefix: '/backoffice' });

  app.setNotFoundHandler((request, reply) => {
    request.log.warn(
      {
        request: {
          method: request.method,
          params: request.params,
          query: request.query,
          url: request.url,
        },
      },
      'Resource not found'
    );

    reply.code(404);

    return { message: 'Not Found' };
  });

  await app.register(testUtilsPlugin);

  if (app.config.NEXT_JOBS_ENABLED) {
    const manager = new JobManager(
      app,
      jobRegistry,
      new URL(app.config.REDIS_CONNECTION_URL),
      '/v2/board/ui'
    );
    jobManager.register(manager);
    app.addHook('onClose', async () => {
      await manager.stop();
    });

    await manager.start();
    await manager.board({ authenticate: authenticateBoard });
  }

  app.get('/health', (request, reply) =>
    reply.status(200).send({ message: 'OK' })
  );
}
