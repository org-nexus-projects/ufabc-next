import type { LeanComponentForEnrollment } from '@/repositories/components-repository.js';
import type { LeanEnrollment } from '@/repositories/enrollments-repository.js';
import { EnrollmentTeacherMapper } from '@/mappers/enrollment-teacher-mapper.js';

export class EnrollmentMapper {
  private readonly teacherMapper: EnrollmentTeacherMapper;

  constructor() {
    this.teacherMapper = new EnrollmentTeacherMapper();
  }

  toResponse(enrollment: LeanEnrollment) {
    return {
      _id: enrollment._id.toString(),
      conceito: enrollment.conceito ?? null,
      comments: enrollment.comments ?? [],
      creditos: enrollment.creditos ?? null,
      disciplina: enrollment.disciplina,
      pratica: this.teacherMapper.toResponse(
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
      teoria: this.teacherMapper.toResponse(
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
}
