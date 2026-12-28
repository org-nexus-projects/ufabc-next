import { Types } from 'mongoose';

import {
  ReactionModel,
  type Reaction,
  type ReactionDocument,
} from '@/models/Reaction.js';

import { BaseRepository } from './base-repository.js';

type FindReactionFilter = {
  commentId: string;
  kind: 'like' | 'recommendation' | 'star';
  userId: string;
};

export class ReactionsRepository extends BaseRepository {
  async create(reaction: Omit<Reaction, 'createdAt' | 'updatedAt'>) {
    this.logger.debug(
      { commentId: reaction.comment, kind: reaction.kind },
      'Creating reaction'
    );

    return await ReactionModel.create(reaction);
  }

  async findActiveByUserAndComment({
    commentId,
    kind,
    userId,
  }: FindReactionFilter) {
    this.logger.debug(
      { commentId, kind, userId },
      'Finding active reaction from user'
    );

    return await ReactionModel.findOne({
      active: true,
      comment: new Types.ObjectId(commentId),
      kind,
      user: new Types.ObjectId(userId),
    });
  }

  async delete(reaction: ReactionDocument) {
    this.logger.debug(
      { commentId: reaction.comment, kind: reaction.kind },
      'Deleting reaction'
    );

    return await reaction.deleteOne();
  }
}
