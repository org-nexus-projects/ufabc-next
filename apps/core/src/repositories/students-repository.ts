import { StudentModel } from '@/models/Student.js';

import { BaseRepository } from './base-repository.js';

export class StudentsRepository extends BaseRepository {
  async existsByRaAndSeason(ra: number, season: string) {
    this.logger.debug({ ra, season }, 'Checking if student exists');

    const student = await StudentModel.exists({ ra, season });
    return student !== null;
  }
}
