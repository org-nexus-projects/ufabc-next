import { currentQuad } from '@next/utils';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import { studentAuth } from '@/hooks/student-auth.js';
import { Unauthenticated } from '@/errors/custom-errors.js';
import { StudentModel } from '@/models/Student.js';
import { findRaByLogin } from '@/utils/resolve-student-ra.js';

const CACHE_TTL = 1000 * 60 * 60 * 24; // 1 day

export const studentsController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const season = currentQuad();
      const { studentId, graduationId } = request.body;
      const tokenRa =
        request.student.ra !== null ? Number(request.student.ra) : Number.NaN;
      const ra =
        Number.isFinite(tokenRa) && tokenRa > 0
          ? tokenRa
          : await findRaByLogin(request.student.login);

      if (ra === null) {
        return await reply.notFound();
      }

      await StudentModel.findOneAndUpdate(
        {
          ra,
          season,
        },
        {
          $set: {
            aluno_id: studentId,
            'cursos.$[].id_curso': graduationId,
          },
        }
      );

      return await reply.send({ message: 'Student updated successfully' });
    },
    method: 'PUT',
    preHandler: [studentAuth],
    schema: {
      body: z.object({
        graduationId: z.number(),
        studentId: z.number(),
      }),
      response: {
        200: z.object({
          message: z.string(),
        }),
      },
    },
    url: '/students',
  });

  app.route({
    handler: async (request, reply) => {
      const season = currentQuad();
      const [student] = await StudentModel.find({
        login: request.student.login,
        season,
      });

      if (student === undefined) {
        return await reply.notFound();
      }

      const response = student.cursos.map((graduation) => ({
        affinity: graduation.ind_afinidade,
        ca: graduation.ca,
        cp: graduation.cp,
        cr: graduation.cr,
        name: graduation.nome_curso,
        shift: graduation.turno,
      }));

      return await reply.send({
        graduations: response,
        ra: student.ra,
      });
    },
    method: 'GET',
    preHandler: [studentAuth],
    schema: {
      response: {
        200: z.object({
          graduations: z
            .object({
              affinity: z.number().nullable(),
              ca: z.number().optional().nullable(),
              cp: z.number().optional().nullable(),
              cr: z.number().optional().nullable(),
              name: z.string(),
              shift: z.enum([
                'Noturno',
                'Matutino',
                'noturno',
                'matutino',
                'n',
                'm',
              ]),
            })
            .array(),
          ra: z.number(),
        }),
      },
    },
    url: '/students',
  });

  app.route({
    handler: async (request, reply) => {
      if (request.student.ra === null) {
        throw new Unauthenticated();
      }

      const connector = new UfabcParserConnector(request.context);
      const login = request.student.login;
      const ra = Number(request.student.ra);
      const sessionId = request.headers['session-id'] ?? '';
      const viewId = request.headers['view-id'] ?? '';
      const cacheKey = `http:students:sigaa:${ra}`;

      const cached = await app.redis.get(cacheKey);
      if (cached !== null && cached !== undefined) {
        app.log.debug({ cacheKey }, 'Student already synced');
        return await reply.status(202).send({
          status: 'cached',
        });
      }

      let studentSync = await app.db.StudentSync.findOne({ ra: String(ra) });

      if (studentSync === null) {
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
    preHandler: [studentAuth],
    schema: {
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
