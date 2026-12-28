import { EnrollmentModel } from '@/models/Enrollment.js';

import { BaseRepository } from './base-repository.js';

export class EnrollmentsRepository extends BaseRepository {
  async findById(enrollmentId: string) {
    this.logger.debug({ enrollmentId }, 'Finding enrollment by id');

    return await EnrollmentModel.findById(enrollmentId);
  }
}
