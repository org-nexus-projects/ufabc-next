import { StudentModel } from '@/models/Student.js';
import type { StudentCourse } from '@/models/Student.js';

import { BaseRepository } from './base-repository.js';

export type LeanStudentCourseRow = {
  aluno_id: number | null;
  cursos: {
    ca?: number | null;
    cp?: number | null;
    cr?: number | null;
    id_curso?: number | null;
    ind_afinidade?: number | null;
    nome_curso: string;
    turno: StudentCourse['turno'];
  };
};

export class StudentsRepository extends BaseRepository {
  async findCourseGroupsBySeason(season: string) {
    this.logger.debug({ season }, 'Finding course groups by season');

    return await StudentModel.aggregate<{
      _id: string;
      ids: Array<number | string | null>;
    }>([
      { $match: { season } },
      { $unwind: '$cursos' },
      { $match: { 'cursos.id_curso': { $ne: null } } },
      {
        $project: {
          'cursos.id_curso': 1,
          'cursos.nome_curso': { $trim: { input: '$cursos.nome_curso' } },
        },
      },
      {
        $group: {
          _id: '$cursos.nome_curso',
          ids: { $push: '$cursos.id_curso' },
        },
      },
    ]);
  }

  async existsByRaAndSeason(ra: number, season: string) {
    this.logger.debug({ ra, season }, 'Checking if student exists');

    const student = await StudentModel.exists({ ra, season });
    return student !== null;
  }

  async existsByAlunoIdAndSeason(alunoId: number, season: string) {
    this.logger.debug({ alunoId, season }, 'Checking if student id exists');

    const student = await StudentModel.exists({ aluno_id: alunoId, season });
    return student !== null;
  }

  async findByRaAndSeason(ra: number, season: string) {
    this.logger.debug({ ra, season }, 'Finding student by ra and season');

    return await StudentModel.findOne({ ra, season });
  }

  async findLeanByLoginAndSeason(login: string, season: string) {
    this.logger.debug({ login, season }, 'Finding student by login and season');

    return await StudentModel.findOne({ login, season }).lean();
  }

  async updateMatriculaByRaAndSeason(
    ra: number,
    season: string,
    studentId: number,
    graduationId: number
  ) {
    this.logger.debug(
      { ra, season, studentId, graduationId },
      'Updating student matricula data'
    );

    await StudentModel.updateOne(
      { ra, season },
      {
        $set: {
          aluno_id: studentId,
          'cursos.$[].id_curso': graduationId,
        },
      }
    );
  }

  async findCourseRowsBySeasonAndAlunoIds(season: string, alunoIds: number[]) {
    this.logger.debug(
      { count: alunoIds.length, season },
      'Finding student course rows'
    );

    return await StudentModel.aggregate<LeanStudentCourseRow>([
      {
        $match: {
          season,
          aluno_id: { $in: alunoIds },
        },
      },
      { $unwind: '$cursos' },
    ]);
  }
}
