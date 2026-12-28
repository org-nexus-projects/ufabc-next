import type { ReactionDocument } from '@/models/Reaction.js';
import type { CommentWithReactions } from '@/repositories/comments-repository.js';

export class CommentMapper {
  toResponse(comment: CommentWithReactions) {
    return {
      _id: comment._id.toString(),
      comment: comment.comment,
      createdAt: comment.createdAt,
      enrollment: {
        _id: comment.enrollment?._id.toString() ?? '',
        conceito: comment.enrollment?.conceito ?? null,
        creditos: comment.enrollment?.creditos ?? null,
        quad: comment.enrollment?.quad ?? 0,
        season: comment.enrollment?.season ?? null,
        year: comment.enrollment?.year ?? 0,
      },
      myReactions: {
        like: comment.myReactions?.like ?? false,
        recommendation: comment.myReactions?.recommendation ?? false,
        star: comment.myReactions?.star ?? false,
      },
      reactionsCount: {
        like: comment.reactionsCount?.like ?? 0,
        recommendation: comment.reactionsCount?.recommendation ?? 0,
        star: comment.reactionsCount?.star ?? 0,
      },
      subject: {
        __v: comment.subject?.__v ?? 0,
        _id: comment.subject?._id.toString() ?? '',
        createdAt: comment.subject?.createdAt,
        creditos: comment.subject?.creditos ?? null,
        name: comment.subject?.name ?? '',
        search: comment.subject?.search ?? null,
        updatedAt: comment.subject?.updatedAt,
      },
      teacher: comment.teacher.toString(),
      updatedAt: comment.updatedAt,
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
