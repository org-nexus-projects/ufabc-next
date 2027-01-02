import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { requireAuth } from '@/middlewares/auth.js';
import {
  commentParamsSchema,
  commentResponseSchema,
  createCommentBodySchema,
  deleteReactionResponseSchema,
  listCommentsQuerySchema,
  listCommentsResponseSchema,
  reactionBodySchema,
  reactionParamsSchema,
  reactionResponseSchema,
  updateCommentBodySchema,
} from '@/schemas/comments.js';
import { CommentsService } from '@/services/comments-service.js';

export const commentsController: FastifyPluginAsyncZod = async (app) => {
  app.route({
    handler: async (request, reply) => {
      const commentsService = new CommentsService(request.context);
      const result = await commentsService.listByTeacher({
        limit: request.query.limit,
        page: request.query.page,
        subjectId: request.query.subjectId,
        teacherId: request.query.teacherId,
        userId: request.user._id,
      });

      return await reply.status(200).send(result);
    },
    method: 'GET',
    preHandler: [requireAuth],
    schema: {
      querystring: listCommentsQuerySchema,
      response: { 200: listCommentsResponseSchema },
    },
    url: '/comments',
  });

  app.route({
    handler: async (request, reply) => {
      const commentsService = new CommentsService(request.context);
      const result = await commentsService.createComment({
        comment: request.body.comment,
        enrollmentId: request.body.enrollment,
        ra: request.user.ra,
        type: request.body.type,
      });

      return await reply.status(200).send(result);
    },
    method: 'POST',
    preHandler: [requireAuth],
    schema: {
      body: createCommentBodySchema,
      response: { 200: commentResponseSchema },
    },
    url: '/comments',
  });

  app.route({
    handler: async (request, reply) => {
      const commentsService = new CommentsService(request.context);
      const result = await commentsService.updateComment({
        commentId: request.params.commentId,
        ra: request.user.ra,
        text: request.body.comment,
      });

      return await reply.status(200).send(result);
    },
    method: 'PATCH',
    preHandler: [requireAuth],
    schema: {
      body: updateCommentBodySchema,
      params: commentParamsSchema,
      response: { 200: commentResponseSchema },
    },
    url: '/comments/:commentId',
  });

  app.route({
    handler: async (request, reply) => {
      const commentsService = new CommentsService(request.context);
      const result = await commentsService.addReaction({
        commentId: request.params.commentId,
        kind: request.body.kind,
        userId: request.user._id,
      });

      return await reply.status(200).send(result);
    },
    method: 'POST',
    preHandler: [requireAuth],
    schema: {
      body: reactionBodySchema,
      params: commentParamsSchema,
      response: { 200: reactionResponseSchema },
    },
    url: '/comments/:commentId/reactions',
  });

  app.route({
    handler: async (request, reply) => {
      const commentsService = new CommentsService(request.context);
      const result = await commentsService.removeReaction({
        commentId: request.params.commentId,
        kind: request.params.kind,
        userId: request.user._id,
      });

      return await reply.status(200).send(result);
    },
    method: 'DELETE',
    preHandler: [requireAuth],
    schema: {
      params: reactionParamsSchema,
      response: { 200: deleteReactionResponseSchema },
    },
    url: '/comments/:commentId/reactions/:kind',
  });
};
