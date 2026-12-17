import { currentQuad } from '@next/utils';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { UFABC_EMAIL_DOMAINS } from '@/constants.js';
import { UfabcParserError } from '@/errors/ufabc-parser.js';
import { jwtVerifyHook } from '@/hooks/jwt-verify.js';
import { matriculaSession } from '@/hooks/matricula-session.js';
import { sigaaSession } from '@/hooks/sigaa-session.js';
import { StudentModel } from '@/models/Student.js';
import { findRaByLogin } from '@/utils/resolve-student-ra.js';

const CACHE_TTL = 1000 * 60 * 60 * 24; // 1 day
const HISTORY_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export const studentsController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const season = currentQuad();
      const { login, studentId, graduationId } = request.body;

      const ra = await findRaByLogin(login);

      if (!ra) {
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
    preHandler: [matriculaSession],
    schema: {
      body: z.object({
        graduationId: z.number(),
        login: z.string(),
        studentId: z.number(),
      }),
      headers: z.object({
        'session-id': z.string(),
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
        login: request.headers.login,
        season,
      });

      if (!student) {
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
    preHandler: [matriculaSession],
    schema: {
      headers: z.object({
        login: z.string(),
        'session-id': z.string(),
      }),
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
      const connector = app.createUfabcParserConnector(request.id);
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

  app.route({
    handler: async (request, reply) => {
      const { ra, email } = request.user;
      const [login, domain] = email?.split('@') ?? [];
      if (!ra || !login || !domain || !UFABC_EMAIL_DOMAINS.includes(domain)) {
        return await reply.forbidden(
          'Confirme sua conta com o e-mail da UFABC antes de enviar o histórico.'
        );
      }

      if (!request.isMultipart()) {
        return await reply.badRequest('Arquivo do histórico é obrigatório.');
      }

      const data = await request.file({
        limits: { fileSize: HISTORY_DOCUMENT_MAX_BYTES, files: 1 },
      });
      if (!data) {
        return await reply.badRequest('Arquivo do histórico é obrigatório.');
      }

      if (data.mimetype !== 'application/pdf') {
        return await reply.badRequest('O histórico precisa ser um arquivo PDF.');
      }

      const buffer = await data.toBuffer();

      let studentSync = await app.db.StudentSync.findOne({ ra: String(ra) });
      if (!studentSync) {
        studentSync = await app.db.StudentSync.create({
          ra: String(ra),
          status: 'created',
          timeline: [
            {
              metadata: { login },
              status: 'created',
            },
          ],
        });
      }

      // The parser answers only after processing the PDF, so student.synced can
      // arrive before it returns: mark the sync awaiting before calling it.
      await studentSync.transition('awaiting', {
        login,
        source: 'history-document',
      });

      const connector = app.createUfabcParserConnector(request.id);

      try {
        await connector.uploadStudentHistory({
          file: {
            buffer,
            filename: data.filename,
            mimetype: data.mimetype,
          },
          login,
          requesterKey: app.config.UFABC_PARSER_REQUESTER_KEY,
        });
      } catch (error: unknown) {
        const isParserError = error instanceof UfabcParserError;
        await studentSync.markFailed(
          isParserError ? error.description : 'History document upload failed',
          {
            code: isParserError ? error.code : undefined,
            login,
            source: 'history-document',
          }
        );
        if (isParserError && error.code === 'UFP0002') {
          return await reply.badRequest(error.description);
        }
        if (isParserError && error.code === 'UFP0001') {
          return await reply.serviceUnavailable(error.description);
        }
        throw error;
      }

      return await reply.status(202).send({
        status: 'processing',
      });
    },
    method: 'POST',
    preHandler: [jwtVerifyHook],
    schema: {
      consumes: ['multipart/form-data'],
      response: {
        202: z.object({
          status: z.literal('processing'),
        }),
      },
    },
    url: '/students/history-document',
  });
};

export default studentsController;
