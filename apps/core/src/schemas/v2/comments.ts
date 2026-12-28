import { z } from 'zod';

import { objectIdSchema } from './archives.js';

export const commentTypeSchema = z.enum(['teoria', 'pratica']);

export const reactionKindSchema = z.enum(['like', 'recommendation', 'star']);

export const commentParamsSchema = z.object({
  commentId: objectIdSchema,
});

export const listCommentsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(10),
  page: z.coerce.number().int().min(0).default(0),
  subjectId: objectIdSchema.optional(),
  teacherId: objectIdSchema,
});

export const createCommentBodySchema = z.object({
  comment: z.string().min(1),
  enrollment: objectIdSchema,
  type: commentTypeSchema,
});

export const updateCommentBodySchema = z.object({
  comment: z.string().min(1),
});

export const reactionBodySchema = z.object({
  kind: reactionKindSchema,
});

export const reactionParamsSchema = z.object({
  commentId: objectIdSchema,
  kind: reactionKindSchema,
});

const commentDateSchema = z.union([z.date(), z.string()]);

const commentEnrollmentResponseSchema = z.object({
  _id: z.string(),
  conceito: z.string().nullish(),
  creditos: z.number().nullish(),
  quad: z.number(),
  season: z.string().nullish(),
  year: z.number(),
});

const commentSubjectResponseSchema = z.object({
  __v: z.number().optional(),
  _id: z.string(),
  createdAt: commentDateSchema.optional(),
  creditos: z.number().nullish(),
  name: z.string(),
  search: z.string().nullish(),
  updatedAt: commentDateSchema.optional(),
});

export const commentResponseSchema = z.object({
  _id: z.string(),
  comment: z.string(),
  createdAt: commentDateSchema,
  enrollment: commentEnrollmentResponseSchema,
  myReactions: z.object({
    like: z.boolean(),
    recommendation: z.boolean(),
    star: z.boolean(),
  }),
  reactionsCount: z
    .object({
      like: z.number().optional(),
      recommendation: z.number().optional(),
      star: z.number().optional(),
    })
    .optional(),
  subject: commentSubjectResponseSchema,
  teacher: z.string(),
  updatedAt: commentDateSchema,
});

export const listCommentsResponseSchema = z.object({
  data: z.array(commentResponseSchema),
  total: z.number(),
});

export const reactionResponseSchema = z.object({
  _id: z.string(),
  active: z.boolean(),
  comment: z.string(),
  kind: reactionKindSchema,
  user: z.string(),
});

export const deleteReactionResponseSchema = z.object({
  status: z.literal('ok'),
});
