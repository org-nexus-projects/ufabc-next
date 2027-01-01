import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { studentAuth } from '@/hooks/auth.js';
import {
  componentRequestsQuerySchema,
  componentRequestsResponseSchema,
  getStudentResponseSchema,
  sigaaSyncHeadersSchema,
  sigaaSyncResponseSchema,
  updateStudentBodySchema,
  updateStudentResponseSchema,
} from '@/schemas/v2/students.js';
import { StudentsService } from '@/services/students-service.js';

export const studentsController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const studentsService = new StudentsService(request.context);
      const result = await studentsService.updateStudent({
        graduationId: request.body.graduationId,
        identity: request.student,
        studentId: request.body.studentId,
      });

      return await reply.status(200).send(result);
    },
    method: 'PUT',
    preHandler: [studentAuth],
    schema: {
      body: updateStudentBodySchema,
      response: { 200: updateStudentResponseSchema },
    },
    url: '/students',
  });

  app.route({
    handler: async (request, reply) => {
      const studentsService = new StudentsService(request.context);
      const result = await studentsService.getStudent(request.student);

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [studentAuth],
    schema: {
      response: { 200: getStudentResponseSchema },
    },
    url: '/students',
  });

  app.route({
    handler: async (request, reply) => {
      const studentsService = new StudentsService(request.context);
      const result = await studentsService.listComponentRequests(
        request.student,
        request.query.season
      );

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [studentAuth],
    schema: {
      querystring: componentRequestsQuerySchema,
      response: { 200: componentRequestsResponseSchema },
    },
    url: '/students/components',
  });

  app.route({
    handler: async (request, reply) => {
      const studentsService = new StudentsService(request.context);
      const result = await studentsService.syncSigaaStudent({
        identity: request.student,
        sessionId: request.headers['session-id'],
        viewId: request.headers['view-id'],
      });

      return await reply.status(202).send(result);
    },
    method: 'POST',
    preHandler: [studentAuth],
    schema: {
      headers: sigaaSyncHeadersSchema,
      response: { 202: sigaaSyncResponseSchema },
    },
    url: '/students/sigaa',
  });
};

export default studentsController;
