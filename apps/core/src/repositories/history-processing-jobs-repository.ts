import { db } from '@next/db/models';
import type { HistoryProcessingJobDocument } from '@next/db/models';

import { BaseRepository } from './base-repository.js';

type ProcessingJobStatus = Parameters<
  HistoryProcessingJobDocument['transition']
>[0];
type ProcessingJobError = Parameters<
  HistoryProcessingJobDocument['markFailed']
>[0];

export class HistoryProcessingJobsRepository extends BaseRepository {
  async addEnrollment(historyJobId: string, enrollmentId: string) {
    this.logger.debug(
      { enrollmentId, historyJobId },
      'Adding enrollment to history processing job'
    );

    const historyJob = await db.HistoryProcessingJob.findById(historyJobId);
    await historyJob?.addEnrollmentReferences([enrollmentId]);
  }

  async createForWebhook({
    idempotencyKey,
    payload,
    ra,
  }: {
    idempotencyKey: string;
    payload: unknown;
    ra: string;
  }) {
    this.logger.debug({ idempotencyKey }, 'Creating history processing job');

    return await db.HistoryProcessingJob.create({
      idempotencyKey,
      payload,
      ra,
      source: 'webhook',
    });
  }

  async findByIdempotencyKey(idempotencyKey: string) {
    this.logger.debug(
      { idempotencyKey },
      'Finding history processing job by idempotency key'
    );

    return await db.HistoryProcessingJob.findOne({ idempotencyKey });
  }

  async markFailed(
    historyJob: HistoryProcessingJobDocument,
    error: ProcessingJobError,
    metadata?: Record<string, unknown>
  ) {
    this.logger.debug(
      { jobId: historyJob._id, code: error.code },
      'Marking history processing job as failed'
    );

    return await historyJob.markFailed(error, metadata);
  }

  async transition(
    historyJob: HistoryProcessingJobDocument,
    status: ProcessingJobStatus,
    metadata?: Record<string, unknown>
  ) {
    this.logger.debug(
      { jobId: historyJob._id, status },
      'Transitioning history processing job'
    );

    return await historyJob.transition(status, metadata);
  }
}
