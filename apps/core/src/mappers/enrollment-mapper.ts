import type { CommentSummary } from '@/models/Comment.js';
import { CommentMapper } from '@/mappers/comment-mapper.js';
import { TeacherMapper } from '@/mappers/teacher-mapper.js';
import type { LeanComponentForEnrollment } from '@/repositories/components-repository.js';
import type {
  EnrollmentTeacher,
  LeanEnrollment,
} from '@/repositories/enrollments-repository.js';

type TeacherResponse = {
  _id: string;
  name: string;
  comment?: {
    _id: string;
    comment: string;
  };
};

export class EnrollmentMapper {
  private readonly commentMapper: CommentMapper;
  private readonly teacherMapper: TeacherMapper;

  constructor() {
    this.commentMapper = new CommentMapper();
    this.teacherMapper = new TeacherMapper();
  }

  toResponse(enrollment: LeanEnrollment) {
    return {
      _id: enrollment._id.toString(),
      conceito: enrollment.conceito ?? null,
      comments: enrollment.comments ?? [],
      creditos: enrollment.creditos ?? null,
      disciplina: enrollment.disciplina,
      pratica: this.toTeacherResponse(
        enrollment.pratica,
        enrollment.praticaComment
      ),
      quad: enrollment.quad,
      subject: enrollment.subject
        ? {
            _id: enrollment.subject._id.toString(),
            name: enrollment.subject.name,
          }
        : null,
      teoria: this.toTeacherResponse(
        enrollment.teoria,
        enrollment.teoriaComment
      ),
      updatedAt: enrollment.updatedAt,
      year: enrollment.year,
    };
  }

  toListResponse(enrollments: LeanEnrollment[]) {
    const data = [];
    for (const enrollment of enrollments) {
      data.push(this.toResponse(enrollment));
    }

    return data;
  }

  toComponentResponse(
    enrollment: LeanEnrollment,
    component: LeanComponentForEnrollment | undefined,
    season: string
  ) {
    return {
      campus: enrollment.campus ?? component?.campus ?? null,
      codigo: component?.codigo ?? '',
      groupURL: component?.groupURL ?? null,
      pratica: enrollment.pratica?.name ?? 'N/A',
      season,
      subject: enrollment.disciplina ?? component?.disciplina ?? '',
      teoria: enrollment.teoria?.name ?? 'N/A',
      turma: enrollment.turma ?? component?.turma ?? null,
      turno: enrollment.turno ?? component?.turno ?? null,
      uf_cod_turma: component?.uf_cod_turma ?? enrollment.uf_cod_turma ?? '',
    };
  }
  private toTeacherResponse(
    teacher: EnrollmentTeacher | null | undefined,
    comment?: CommentSummary | null
  ): TeacherResponse | null {
    if (teacher === null || teacher === undefined) {
      return null;
    }

    const response: TeacherResponse = this.teacherMapper.toResponse(teacher);
    if (comment !== null && comment !== undefined) {
      response.comment = this.commentMapper.toSummaryResponse(comment);
    }

    return response;
  }
}
