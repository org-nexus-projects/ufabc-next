import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { TEACHER_CHAT_USERS } from '@/constants.js';
import { permissionVerifyHook } from '@/hooks/permission-verify.js';
import {
  teacherChatBodySchema,
  teacherChatParamsSchema,
  teacherChatResponseSchema,
} from '@/schemas/v2/teacher-chat.js';
import { TeacherChatService } from '@/services/teacher-chat-service.js';

export const teacherChatController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request) => {
      const service = new TeacherChatService({
        agentUrl: app.config.NEXT_AGENT_URL,
        dailyLimit: app.config.CHAT_DAILY_LIMIT,
        globalTraceId: request.id,
        redis: app.redis,
        timeoutMs: app.config.CHAT_TIMEOUT_MS,
      });

      return await service.answer({
        body: request.body,
        teacherId: request.params.teacherId,
        userId: request.user._id,
      });
    },
    method: 'POST',
    preHandler: [permissionVerifyHook(TEACHER_CHAT_USERS)],
    schema: {
      body: teacherChatBodySchema,
      params: teacherChatParamsSchema,
      response: {
        200: teacherChatResponseSchema,
      },
    },
    url: '/teachers/:teacherId/chat',
  });
};
