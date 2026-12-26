import { Types } from 'mongoose';

import { CommentModel } from '@/models/Comment.js';
import type { AppContext } from '@/utils/context.js';

import { BaseRepository } from './base-repository.js';

export type CommentsRepositoryOptions = {
  model?: typeof CommentModel;
};

export type RecentComment = {
  comment: string;
  createdAt: Date;
};

export class CommentsRepository extends BaseRepository {
  private readonly model: typeof CommentModel;

  constructor(context: AppContext, options: CommentsRepositoryOptions = {}) {
    super(context);
    this.model = options.model ?? CommentModel;
  }

  async countActiveByTeacher(teacherId: string, createdAfter?: Date) {
    this.logger.debug({ createdAfter, teacherId }, 'Counting active comments');

    const filter: Record<string, unknown> = {
      active: true,
      teacher: new Types.ObjectId(teacherId),
    };
    if (createdAfter) {
      filter.createdAt = { $gt: createdAfter };
    }

    return await this.model.countDocuments(filter);
  }

  async findRecentActiveByTeacher(teacherId: string, limit: number) {
    this.logger.debug({ limit, teacherId }, 'Finding recent active comments');

    return await this.model
      .find(
        { active: true, teacher: new Types.ObjectId(teacherId) },
        { comment: 1, createdAt: 1 }
      )
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean<RecentComment[]>();
  }
}
