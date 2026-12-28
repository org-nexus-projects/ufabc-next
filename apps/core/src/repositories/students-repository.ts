import { StudentModel } from '@/models/Student.js';

import { BaseRepository } from './base-repository.js';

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
}
