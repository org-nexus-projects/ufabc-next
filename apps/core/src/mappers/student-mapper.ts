import type { History } from '@/models/History.js';
import type { StudentCourse } from '@/models/Student.js';

type HistoryDisciplina = History['disciplinas'][number];

export type LeanStudent = {
  ra: number;
  cursos: Array<{
    ca?: number | null;
    cp?: number | null;
    cr?: number | null;
    ind_afinidade: number;
    nome_curso: string;
    turno: StudentCourse['turno'];
  }>;
};

export class StudentMapper {
  toUpdateResponse(studentId: number, disciplinas: HistoryDisciplina[]) {
    const components = [];

    for (const disciplina of disciplinas) {
      components.push({
        conceito: disciplina.conceito ?? null,
        disciplina: disciplina.disciplina,
      });
    }

    return {
      components,
      studentId,
    };
  }

  toMatriculaResponse(student: LeanStudent) {
    const graduations = [];

    for (const graduation of student.cursos) {
      graduations.push({
        affinity: graduation.ind_afinidade,
        ca: graduation.ca,
        cp: graduation.cp,
        cr: graduation.cr,
        name: graduation.nome_curso,
        shift: graduation.turno,
      });
    }

    return {
      graduations,
      ra: student.ra,
    };
  }
}
