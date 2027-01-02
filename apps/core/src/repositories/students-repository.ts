import { StudentModel } from '@/models/Student.js';
import type { StudentCourse } from '@/models/Student.js';

import { BaseRepository } from './base-repository.js';

export type StudentCourseGroup = {
  _id: string;
  ids: Array<number | string | null>;
};

export type StudentCourseRow = {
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

    return await StudentModel.aggregate<StudentCourseGroup>([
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

  async findCourseIdsByNames(courseNames: string[]) {
    this.logger.debug({ courseNames }, 'Finding course ids by names');

    const rows = await StudentModel.aggregate<{ ids: number[] }>([
      { $unwind: '$cursos' },
      { $match: { 'cursos.id_curso': { $ne: null } } },
      {
        $project: {
          id_curso: '$cursos.id_curso',
          nome_curso: { $trim: { input: '$cursos.nome_curso' } },
        },
      },
      {
        $match: {
          nome_curso: { $in: courseNames },
        },
      },
      { $group: { _id: null, ids: { $addToSet: '$id_curso' } } },
    ]);

    if (rows.length === 0) {
      return [];
    }

    return rows[0].ids;
  }

  async countBySeason(season: string) {
    this.logger.debug({ season }, 'Counting students by season');

    return await StudentModel.countDocuments({ season });
  }

  async existsByStudentIdAndSeason(studentId: number, season: string) {
    this.logger.debug({ season, studentId }, 'Checking if student id exists');

    const student = await StudentModel.exists({ aluno_id: studentId, season });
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
      { graduationId, ra, season, studentId },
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

  async findCourseRowsBySeasonAndAlunoIds(
    season: string,
    studentIds: number[]
  ) {
    this.logger.debug(
      { count: studentIds.length, season },
      'Finding student course rows'
    );

    return await StudentModel.aggregate<StudentCourseRow>([
      {
        $match: {
          aluno_id: { $in: studentIds },
          season,
        },
      },
      { $unwind: '$cursos' },
    ]);
  }

  async saveCourseFromParser({
    course,
    login,
    ra,
    season,
  }: {
    course: StudentCourse;
    login: string;
    ra: number;
    season: string;
  }) {
    this.logger.debug({ ra, season }, 'Saving parser course for student');

    const updateResult = await StudentModel.updateOne(
      {
        ra,
        season,
        'cursos.nome_curso': course.nome_curso,
      },
      {
        $set: {
          'cursos.$.ca': course.ca,
          'cursos.$.cp': course.cp,
          'cursos.$.cr': course.cr,
          'cursos.$.ind_afinidade': course.ind_afinidade,
          'cursos.$.turno': course.turno,
          login,
        },
      }
    );

    if (updateResult.matchedCount === 0) {
      await StudentModel.updateOne(
        { ra, season },
        {
          $push: { cursos: course },
          $set: { login },
        },
        { upsert: true }
      );
    }
  }
}
