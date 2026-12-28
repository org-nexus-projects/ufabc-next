import type { CommentSummary } from '@/models/Comment.js';

export class EnrollmentCommentMapper {
  toResponse(comment: CommentSummary) {
    return {
      _id: comment._id.toString(),
      comment: comment.comment,
    };
  }
}
