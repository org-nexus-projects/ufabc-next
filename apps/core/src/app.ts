import { join } from 'node:path';

import { fastifyAutoload } from '@fastify/autoload';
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
import componentsController from './controllers/components-controller.js';
import { helpController } from './controllers/help-controller.js';
import { historiesController } from './controllers/histories-controller.js';
import { loginController } from './controllers/login-controller.js';
import studentsController from './controllers/students-controller.js';
import { teacherSummaryController } from './controllers/teacher-summary-controller.js';
import { UfabcParserIncomingWebhookController } from './controllers/ufabc-parser-webhook-controller.js';
import { authenticateBoard } from './hooks/board-authenticate.js';
import { jobRegistry } from './jobs/registry.js';
import errorHandlerPlugin from './plugins/v2/error-handler.js';
import memoryMonitorPlugin from './plugins/v2/memory-monitor.js';
import redisV2Plugin from './plugins/v2/redis.js';
import { setupV2Routes } from './plugins/v2/setup.js';
import testUtilsPlugin from './plugins/v2/test-utils.js';
import { jobManager } from './utils/job-manager.js';

declare module 'fastify' {
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface FastifyInstance {
    db: DatabaseModels;
    rawMongoose: Mongoose;
  }
}

const routesV2 = [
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
  UfabcParserIncomingWebhookController,
  authenticationController,
  teacherSummaryController,
  helpController,
  historiesController,
];

export async function buildApp(
  app: FastifyInstance,
  opts: FastifyServerOptions = {}
) {
  await app.register(fastifyAutoload, {
    dir: join(import.meta.dirname, 'plugins/external'),
    options: { ...opts },
  });

  await app.register(fastifyAutoload, {
    dir: join(import.meta.dirname, 'plugins/custom'),
    options: { ...opts },
  });

  await app.register(redisV2Plugin);
  await app.register(dbPlugin, { config: app.config });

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

  await setupV2Routes(app, routesV2);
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
