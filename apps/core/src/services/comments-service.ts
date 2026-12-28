import { Types } from 'mongoose';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES } from '@/constants.js';
import {
  CommentNotFound,
  EnrollmentNotFound,
  Forbidden,
  InvalidEnrollment,
  ReactionNotFound,
} from '@/errors/custom-errors.js';
import { CommentMapper } from '@/mappers/comment-mapper.js';
import { CommentsRepository } from '@/repositories/comments-repository.js';
import { EnrollmentsRepository } from '@/repositories/enrollments-repository.js';
import { ReactionsRepository } from '@/repositories/reactions-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

type CommentType = 'teoria' | 'pratica';
type ReactionKind = 'like' | 'recommendation' | 'star';

type ListCommentsInput = {
  limit: number;
  page: number;
  subjectId?: string;
  teacherId: string;
  userId: string;
};

type CreateCommentInput = {
  comment: string;
  enrollmentId: string;
  ra: number;
  type: CommentType;
};

type UpdateCommentInput = {
  commentId: string;
  ra: number;
  text: string;
};

type ReactionInput = {
  commentId: string;
  kind: ReactionKind;
  userId: string;
};

export class CommentsService extends BaseService {
  private readonly commentsRepository: CommentsRepository;
  private readonly enrollmentsRepository: EnrollmentsRepository;
  private readonly commentsMapper: CommentMapper;
  private readonly queueConnector: QueueConnector;
  private readonly reactionsRepository: ReactionsRepository;

  constructor(context: AppContext) {
    super(context);
    this.commentsMapper = new CommentMapper();
    this.commentsRepository = new CommentsRepository(context);
    this.enrollmentsRepository = new EnrollmentsRepository(context);
    this.queueConnector = new QueueConnector(context);
    this.reactionsRepository = new ReactionsRepository(context);
  }

  async listByTeacher({
    limit,
    page,
    subjectId,
    teacherId,
    userId,
  }: ListCommentsInput) {
    const { data, total } = await this.commentsRepository.findPageByTeacher({
      limit,
      page,
      subjectId,
      teacherId,
      userId,
    });

    return this.commentsMapper.toPageResponse(data, total);
  }

  async createComment({ comment, enrollmentId, ra, type }: CreateCommentInput) {
    const enrollment = await this.enrollmentsRepository.findById(enrollmentId);

    if (enrollment === null) {
      throw new EnrollmentNotFound();
    }

    if (Number(ra) !== Number(enrollment.ra)) {
      throw new Forbidden();
    }

    if (
      enrollment.subject === undefined ||
      enrollment.subject === null ||
      enrollment.ra === undefined ||
      enrollment.ra === null
    ) {
      throw new InvalidEnrollment();
    }

    const teacher = enrollment[type];
    if (teacher === undefined || teacher === null) {
      throw new InvalidEnrollment();
    }

    const created = await this.commentsRepository.create({
      comment,
      enrollment: enrollment._id,
      ra: enrollment.ra.toString(),
      subject: enrollment.subject,
      teacher,
      type,
    });

    await this.queueConnector.dispatch(JOB_NAMES.TEACHER_COMMENT_CREATED, {
      teacherId: teacher.toString(),
    });

    const populated = await this.commentsRepository.findPopulatedById(
      created._id.toString()
    );

    if (populated === null) {
      throw new CommentNotFound();
    }

    return this.commentsMapper.toResponse(populated);
  }

  async updateComment({ commentId, ra, text }: UpdateCommentInput) {
    const comment = await this.commentsRepository.findActiveById(commentId);

    if (comment === null) {
      throw new CommentNotFound();
    }

    if (Number(ra) !== Number(comment.ra)) {
      throw new Forbidden();
    }

    comment.comment = text;
    await this.commentsRepository.save(comment);

    const populated =
      await this.commentsRepository.findPopulatedById(commentId);

    if (populated === null) {
      throw new CommentNotFound();
    }

    return this.commentsMapper.toResponse(populated);
  }

  async addReaction({ commentId, kind, userId }: ReactionInput) {
    const comment = await this.commentsRepository.findActiveById(commentId);

    if (comment === null) {
      throw new CommentNotFound();
    }

    const reaction = await this.reactionsRepository.create({
      active: true,
      comment: comment._id,
      kind,
      user: new Types.ObjectId(userId),
    });

    return this.commentsMapper.toReactionResponse(reaction);
  }

  async removeReaction({ commentId, kind, userId }: ReactionInput) {
    const reaction = await this.reactionsRepository.findActiveByUserAndComment({
      commentId,
      kind,
      userId,
    });

    if (reaction === null) {
      throw new ReactionNotFound();
    }

    await this.reactionsRepository.delete(reaction);

    return { status: 'ok' as const };
  }
}
