import { db } from '@next/db/models';

import { BaseRepository } from './base-repository.js';

export class HistoryProcessingJobsRepository extends BaseRepository {
  async addEnrollment(historyJobId: string, enrollmentId: string) {
    this.logger.debug(
      { enrollmentId, historyJobId },
      'Adding enrollment to history processing job'
    );

    const historyJob = await db.HistoryProcessingJob.findById(historyJobId);
    await historyJob?.addEnrollmentReferences([enrollmentId]);
  }
}
