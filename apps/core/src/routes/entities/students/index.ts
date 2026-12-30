import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { studentAuth } from '@/hooks/student-auth.js';
import { updateStudentSchema } from '@/schemas/entities/students.js';

import { update } from './service.js';

const plugin: FastifyPluginAsyncZod = async (app) => {
  app.put(
    '/',
    { preHandler: [studentAuth], schema: updateStudentSchema },
    async (request, reply) => {
      const { studentId, graduationId } = request.body;

      const updatedStudent = await update({
        graduationId,
        login: request.student.login,
        ra: null,
        studentId,
      });

      if (!updatedStudent) {
        return await reply.notFound('Could not find student');
      }

      return updatedStudent;
    }
  );
};

export default plugin;
