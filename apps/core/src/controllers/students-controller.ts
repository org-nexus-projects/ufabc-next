import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import { matriculaSession } from '@/hooks/matricula-session.js';
import { sigaaSession } from '@/hooks/sigaa-session.js';
import {
  getStudentResponseSchema,
  updateStudentBodySchema,
  updateStudentResponseSchema,
} from '@/schemas/v2/students.js';
import { StudentsService } from '@/services/students-service.js';

const CACHE_TTL = 1000 * 60 * 60 * 24; // 1 day

export const studentsController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const studentsService = new StudentsService(request.context);
      const result = await studentsService.updateStudent(request.body);

      return await reply.status(200).send(result);
    },
    method: 'PUT',
    preHandler: [matriculaSession],
    schema: {
      body: updateStudentBodySchema,
      headers: z.object({
        'session-id': z.string(),
      }),
      response: {
        200: updateStudentResponseSchema,
      },
    },
    url: '/students',
  });

  app.route({
    handler: async (request, reply) => {
      const studentsService = new StudentsService(request.context);
      const result = await studentsService.getStudent(request.headers.login);

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [matriculaSession],
    schema: {
      headers: z.object({
        login: z.string(),
        'session-id': z.string(),
      }),
      response: {
        200: getStudentResponseSchema,
      },
    },
    url: '/students',
  });

  app.route({
    handler: async (request, reply) => {
      const connector = new UfabcParserConnector(request.context);
      const { ra, login } = request.body;
      const { sessionId, viewId } = request.sigaaSession;
      const cacheKey = `http:students:sigaa:${ra}`;

      const cached = await app.redis.get(cacheKey);
      if (cached) {
        app.log.debug({ cacheKey }, 'Student already synced');
        return await reply.status(202).send({
          status: 'cached',
        });
      }

      let studentSync = await app.db.StudentSync.findOne({ ra: String(ra) });
      if (!studentSync) {
        studentSync = await app.db.StudentSync.create({
          ra: String(ra),
          status: 'created',
          timeline: [
            {
              metadata: {
                login,
              },
              status: 'created',
            },
          ],
        });
      }

      await connector.syncStudent({
        requesterKey: app.config.UFABC_PARSER_REQUESTER_KEY,
        sessionId,
        viewId,
      });

      await studentSync.transition('awaiting', {
        login,
        source: 'sigaa',
      });
      await app.redis.set(cacheKey, login, 'PX', CACHE_TTL);

      return await reply.status(202).send({
        status: 'success',
      });
    },
    method: 'POST',
    preHandler: [sigaaSession],
    schema: {
      body: z.object({
        login: z.string(),
        ra: z.number(),
      }),
      headers: z.object({
        'session-id': z.string(),
        'view-id': z.string(),
      }),
      response: {
        202: z.object({
          status: z.string(),
        }),
      },
    },
    url: '/students/sigaa',
  });
};

export default studentsController;
