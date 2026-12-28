import type { CommentSummary } from '@/models/Comment.js';
import type { ReactionDocument } from '@/models/Reaction.js';
import type { CommentWithReactions } from '@/repositories/comments-repository.js';

export class CommentMapper {
  toResponse(comment: CommentWithReactions) {
    return {
      _id: comment._id.toString(),
      comment: comment.comment,
      createdAt: comment.createdAt,
      enrollment: {
        conceito: comment.enrollment?.conceito ?? null,
        quad: comment.enrollment?.quad ?? 0,
        season: comment.enrollment?.season ?? null,
        year: comment.enrollment?.year ?? 0,
      },
      myReactions: {
        like: comment.myReactions?.like ?? false,
        recommendation: comment.myReactions?.recommendation ?? false,
      },
      reactionsCount: {
        like: comment.reactionsCount?.like ?? 0,
        recommendation: comment.reactionsCount?.recommendation ?? 0,
      },
      subject: {
        name: comment.subject?.name ?? '',
      },
    };
  }

  toSummaryResponse(comment: CommentSummary) {
    return {
      _id: comment._id.toString(),
      comment: comment.comment,
    };
  }

  toPageResponse(comments: CommentWithReactions[], total: number) {
    const data = [];
    for (const comment of comments) {
      data.push(this.toResponse(comment));
    }

    return { data, total };
  }

  toReactionResponse(reaction: ReactionDocument) {
    return {
      _id: reaction._id.toString(),
      active: reaction.active,
      comment: reaction.comment.toString(),
      kind: reaction.kind,
      user: reaction.user.toString(),
    };
  }
}
