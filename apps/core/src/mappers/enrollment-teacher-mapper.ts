import type { CommentSummary } from '@/models/Comment.js';
import { EnrollmentCommentMapper } from '@/mappers/enrollment-comment-mapper.js';
import type { EnrollmentTeacher } from '@/repositories/enrollments-repository.js';

type TeacherResponse = {
  _id: string;
  name: string;
  comment?: {
    _id: string;
    comment: string;
  };
};

export class EnrollmentTeacherMapper {
  private readonly commentMapper: EnrollmentCommentMapper;

  constructor() {
    this.commentMapper = new EnrollmentCommentMapper();
  }

  toResponse(
    teacher: EnrollmentTeacher | null | undefined,
    comment?: CommentSummary | null
  ): TeacherResponse | null {
    if (teacher === null || teacher === undefined) {
      return null;
    }

    const response: TeacherResponse = {
      _id: teacher._id.toString(),
      name: teacher.name,
    };
    if (comment !== null && comment !== undefined) {
      response.comment = this.commentMapper.toResponse(comment);
    }

    return response;
  }
}
