import {
  type AnyObject,
  type QueryFilter as FilterQuery,
  Types,
} from 'mongoose';

import { CommentModel, type CommentDocument } from '@/models/Comment.js';

import { BaseRepository } from './base-repository.js';

export type RecentComment = {
  comment: string;
  createdAt: Date;
};

type CommentEnrollment = {
  conceito?: string | null;
  quad: number;
  season?: string | null;
  year: number;
};

type CommentSubject = {
  name: string;
};

export type CommentWithReactions = {
  _id: Types.ObjectId;
  comment: string;
  createdAt: Date;
  enrollment: CommentEnrollment | null;
  myReactions?: {
    like: boolean;
    recommendation: boolean;
    star: boolean;
  };
  reactionsCount?: {
    like?: number;
    recommendation?: number;
    star?: number;
  } | null;
  subject: CommentSubject | null;
  teacher: Types.ObjectId;
  updatedAt: Date;
};

export type EnrollmentCommentSummary = {
  _id: Types.ObjectId;
  comment: string;
  type: 'pratica' | 'teoria';
};

export type NewComment = {
  comment: string;
  enrollment: Types.ObjectId;
  ra: string;
  subject: Types.ObjectId;
  teacher: Types.ObjectId;
  type: 'pratica' | 'teoria';
};

type ListCommentsFilter = {
  limit: number;
  page: number;
  subjectId?: string;
  teacherId: string;
  userId: string;
};

export class CommentsRepository extends BaseRepository {
  async countActiveByTeacher(teacherId: string, createdAfter?: Date) {
    this.logger.debug({ createdAfter, teacherId }, 'Counting active comments');

    const filter: Record<string, unknown> = {
      active: true,
      teacher: new Types.ObjectId(teacherId),
    };
    if (createdAfter) {
      filter.createdAt = { $gt: createdAfter };
    }

    return await CommentModel.countDocuments(filter);
  }

  async findRecentActiveByTeacher(teacherId: string, limit: number) {
    this.logger.debug({ limit, teacherId }, 'Finding recent active comments');

    return await CommentModel.find(
      { active: true, teacher: new Types.ObjectId(teacherId) },
      { comment: 1, createdAt: 1 }
    )
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean<RecentComment[]>();
  }

  async findByEnrollment(enrollmentId: string) {
    this.logger.debug({ enrollmentId }, 'Finding comments by enrollment');

    return await CommentModel.find({ enrollment: enrollmentId })
      .select('_id comment type')
      .lean<EnrollmentCommentSummary[]>();
  }

  async create(comment: NewComment) {
    this.logger.debug({ enrollment: comment.enrollment }, 'Creating comment');

    return await CommentModel.create(comment);
  }

  async findActiveById(commentId: string) {
    this.logger.debug({ commentId }, 'Finding active comment by id');

    return await CommentModel.findOne({ _id: commentId, active: true });
  }

  async findPopulatedById(commentId: string) {
    this.logger.debug({ commentId }, 'Finding populated comment by id');

    return await CommentModel.findById(commentId)
      .populate<{
        enrollment: CommentWithReactions['enrollment'];
        subject: CommentWithReactions['subject'];
      }>([
        { path: 'enrollment', select: 'conceito quad season year -_id' },
        { path: 'subject', select: 'name -_id' },
      ])
      .lean<CommentWithReactions>();
  }

  async findPageByTeacher({
    limit,
    page,
    subjectId,
    teacherId,
    userId,
  }: ListCommentsFilter) {
    this.logger.debug(
      { limit, page, subjectId, teacherId },
      'Listing comments for teacher'
    );

    const filter: FilterQuery<AnyObject> = {
      active: true,
      teacher: new Types.ObjectId(teacherId),
    };
    if (subjectId) {
      filter.subject = new Types.ObjectId(subjectId);
    }

    const result = await CommentModel.commentsByReaction(
      filter,
      new Types.ObjectId(userId),
      [
        { path: 'enrollment', select: 'conceito quad season year -_id' },
        { path: 'subject', select: 'name -_id' },
      ],
      limit,
      page
    );

    return result as unknown as {
      data: CommentWithReactions[];
      total: number;
    };
  }

  async save(comment: CommentDocument) {
    this.logger.debug({ commentId: comment._id }, 'Saving comment');

    return await comment.save();
  }
}
