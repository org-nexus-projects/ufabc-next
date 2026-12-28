import type { LeanComponentForEnrollment } from '@/repositories/components-repository.js';
import type { EnrollmentCommentSummary } from '@/repositories/comments-repository.js';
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
  toResponse(
    enrollment: LeanEnrollment,
    comments: EnrollmentCommentSummary[] = []
  ) {
    const teoriaComment = this.findLatestComment(comments, 'teoria');
    const praticaComment = this.findLatestComment(comments, 'pratica');

    return {
      _id: enrollment._id.toString(),
      conceito: enrollment.conceito ?? null,
      comments: enrollment.comments ?? [],
      creditos: enrollment.creditos ?? null,
      disciplina: enrollment.disciplina,
      pratica: this.toTeacherResponse(enrollment.pratica, praticaComment),
      quad: enrollment.quad,
      subject: enrollment.subject
        ? {
            _id: enrollment.subject._id.toString(),
            name: enrollment.subject.name,
          }
        : null,
      teoria: this.toTeacherResponse(enrollment.teoria, teoriaComment),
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

  private findLatestComment(
    comments: EnrollmentCommentSummary[],
    type: 'pratica' | 'teoria'
  ) {
    let latest: EnrollmentCommentSummary | undefined;
    for (const comment of comments) {
      if (comment.type === type) {
        latest = comment;
      }
    }
    return latest;
  }

  private toTeacherResponse(
    teacher: EnrollmentTeacher | null | undefined,
    comment: EnrollmentCommentSummary | undefined
  ): TeacherResponse | null {
    if (teacher === null || teacher === undefined) {
      return null;
    }

    const response: TeacherResponse = {
      _id: teacher._id.toString(),
      name: teacher.name,
    };
    if (comment !== undefined) {
      response.comment = {
        _id: comment._id.toString(),
        comment: comment.comment,
      };
    }

    return response;
  }
}
