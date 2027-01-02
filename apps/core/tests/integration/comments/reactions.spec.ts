import { startTestStack, type TestStack } from '@next/testing/containers';
import { fastify, type FastifyInstance } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../../../src/app.js';
import { CommentModel } from '../../../src/models/Comment.js';
import { ReactionModel } from '../../../src/models/Reaction.js';

describe('DELETE /v2/comments/:commentId/reactions/:kind', () => {
  let stack: TestStack;
  let app: FastifyInstance;
  const userId = new Types.ObjectId();
  const otherUserId = new Types.ObjectId();

  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await stack.stop();
  });

  it('removes only the reaction of the requesting user', async () => {
    const comment = await CommentModel.create({
      comment: 'Comentário de teste',
      enrollment: new Types.ObjectId(),
      ra: '11202600000',
      subject: new Types.ObjectId(),
      teacher: new Types.ObjectId(),
      type: 'teoria',
    });
    await ReactionModel.create({
      comment: comment._id,
      kind: 'like',
      user: otherUserId,
    });
    await ReactionModel.create({
      comment: comment._id,
      kind: 'star',
      user: userId,
    });
    const token = app.jwt.sign({
      _id: userId.toString(),
      confirmed: true,
      email: 'reaction.test@aluno.ufabc.edu.br',
      permissions: [],
      ra: 11202600000,
    });

    const response = await app.inject({
      headers: { Authorization: `Bearer ${token}` },
      method: 'DELETE',
      url: `/v2/comments/${comment._id}/reactions/star`,
    });

    const reactions = await ReactionModel.find({ comment: comment._id }).lean();
    const updatedComment = await CommentModel.findOne({
      _id: comment._id,
    }).lean();

    expect(response.statusCode).toBe(200);
    expect(reactions).toHaveLength(1);
    expect(reactions[0]?.user.toString()).toBe(otherUserId.toString());
    expect(updatedComment?.reactionsCount?.star).toBe(0);
    expect(updatedComment?.reactionsCount?.like).toBe(1);
  });
});
