import { randomInt, randomUUID } from 'node:crypto';

import type { TestStack } from '@next/testing/containers';
import { startTestStack } from '@next/testing/containers';
import type { FastifyInstance } from 'fastify';
import { fastify } from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '@/app.js';
import { CommentModel } from '@/models/Comment.js';
import { EnrollmentModel } from '@/models/Enrollment.js';
import { SubjectModel } from '@/models/Subject.js';
import { TeacherModel } from '@/models/Teacher.js';

let stack: TestStack;
let app: FastifyInstance;

function signIn(userId: string, ra: number) {
  return app.jwt.sign({ _id: userId, ra, permissions: [] });
}

describe('Comments', () => {
  beforeAll(async () => {
    stack = await startTestStack();
    app = fastify({ genReqId: () => randomUUID(), logger: false });
    await app.register(fp(buildApp), {
      config: { ...stack.config, NODE_ENV: 'test' },
    });
    await app.ready();
  });

  afterAll(async () => {
    await CommentModel.deleteMany({});
    await EnrollmentModel.deleteMany({});
    await SubjectModel.deleteMany({});
    await TeacherModel.deleteMany({});
    await app.close();
    await stack.stop();
  });

  it('creates, lists and updates a comment', async () => {
    const ra = randomInt(11_401_000_000, 11_409_999_999);
    const userId = randomUUID();
    const teacher = await TeacherModel.create({ name: 'Teacher Test' });
    const subject = await SubjectModel.create({
      creditos: 4,
      name: 'Subject Test',
      search: 'Subject Test',
      uf_subject_code: ['TEST001'],
    });
    const enrollment = await EnrollmentModel.create({
      disciplina: 'Subject Test',
      quad: 1,
      ra,
      season: '2026:1',
      subject: subject._id,
      teoria: teacher._id,
      year: 2026,
    });
    const token = signIn(userId, ra);

    const createResponse = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: 'POST',
      payload: {
        comment: 'Primeiro comentário',
        enrollment: enrollment._id.toString(),
        type: 'teoria',
      },
      url: '/v2/comments',
    });

    expect(createResponse.statusCode).toBe(200);
    const created = createResponse.json();
    expect(created.comment).toBe('Primeiro comentário');

    const listResponse = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: 'GET',
      query: {
        teacherId: teacher._id.toString(),
        subjectId: subject._id.toString(),
      },
      url: '/v2/comments',
    });

    expect(listResponse.statusCode).toBe(200);
    expect(listResponse.json()).toMatchObject({
      total: 1,
      data: [
        {
          comment: 'Primeiro comentário',
          subject: {
            name: 'Subject Test',
          },
        },
      ],
    });

    const updateResponse = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: 'PATCH',
      payload: { comment: 'Comentário atualizado' },
      url: `/v2/comments/${created._id}`,
    });

    expect(updateResponse.statusCode).toBe(200);
    expect(updateResponse.json().comment).toBe('Comentário atualizado');

    const updatedListResponse = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: 'GET',
      query: { teacherId: teacher._id.toString() },
      url: '/v2/comments',
    });

    expect(updatedListResponse.json().data[0].comment).toBe(
      'Comentário atualizado'
    );
  });

  it('adds and removes a reaction', async () => {
    const ra = randomInt(11_401_000_000, 11_409_999_999);
    const userId = randomUUID();
    const teacher = await TeacherModel.create({ name: 'Teacher Test' });
    const subject = await SubjectModel.create({
      creditos: 4,
      name: 'Subject Test',
      search: 'Subject Test',
      uf_subject_code: [`TEST${randomInt(1, 999_999)}`],
    });
    const enrollment = await EnrollmentModel.create({
      disciplina: 'Subject Test',
      quad: 1,
      ra,
      season: '2026:1',
      subject: subject._id,
      teoria: teacher._id,
      year: 2026,
    });
    const token = signIn(userId, ra);

    const createResponse = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: 'POST',
      payload: {
        comment: 'Comentário para reação',
        enrollment: enrollment._id.toString(),
        type: 'teoria',
      },
      url: '/v2/comments',
    });
    const commentId = createResponse.json()._id;

    const reactionResponse = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: 'POST',
      payload: { kind: 'like' },
      url: `/v2/comments/${commentId}/reactions`,
    });

    expect(reactionResponse.statusCode).toBe(200);
    expect(reactionResponse.json().kind).toBe('like');

    const likedListResponse = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: 'GET',
      query: { teacherId: teacher._id.toString() },
      url: '/v2/comments',
    });

    expect(likedListResponse.json().data[0].myReactions.like).toBe(true);
    expect(likedListResponse.json().data[0].reactionsCount.like).toBe(1);

    const deleteReactionResponse = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: 'DELETE',
      url: `/v2/comments/${commentId}/reactions/like`,
    });

    expect(deleteReactionResponse.statusCode).toBe(200);
    expect(deleteReactionResponse.json()).toEqual({ status: 'ok' });

    const removedListResponse = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: 'GET',
      query: { teacherId: teacher._id.toString() },
      url: '/v2/comments',
    });

    expect(removedListResponse.json().data[0].myReactions.like).toBe(false);
    expect(removedListResponse.json().data[0].reactionsCount.like).toBe(0);
  });
});
