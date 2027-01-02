import { db } from '@next/db/models';
import type { StudentSyncDocument } from '@next/db/models';

import { BaseRepository } from './base-repository.js';

type StudentSyncStatus = Parameters<StudentSyncDocument['transition']>[0];

export class StudentSyncRepository extends BaseRepository {
  async findByRa(ra: number | string) {
    this.logger.debug({ ra }, 'Finding student sync by ra');

    return await db.StudentSync.findOne({ ra: String(ra) });
  }

  async findOrCreate(ra: number, login: string): Promise<StudentSyncDocument> {
    this.logger.debug({ ra }, 'Finding or creating student sync');

    const existing = await db.StudentSync.findOne({ ra: String(ra) });

    if (existing !== null) {
      return existing;
    }

    return await db.StudentSync.create({
      ra: String(ra),
      status: 'created',
      timeline: [
        {
          metadata: {
            login,
          },
          status: 'created',
        },
      ],
    });
  }

  async markAwaiting(studentSync: StudentSyncDocument, login: string) {
    this.logger.debug({ ra: studentSync.ra }, 'Marking student sync awaiting');

    await studentSync.transition('awaiting', {
      login,
      source: 'sigaa',
    });
  }

  async markFailed(
    studentSync: StudentSyncDocument,
    error: string,
    metadata?: Record<string, unknown>
  ) {
    this.logger.debug(
      { ra: studentSync.ra },
      'Marking student sync as failed'
    );

    return await studentSync.markFailed(error, metadata);
  }

  async transition(
    studentSync: StudentSyncDocument,
    status: StudentSyncStatus,
    metadata?: Record<string, unknown>
  ) {
    this.logger.debug(
      { ra: studentSync.ra, status },
      'Transitioning student sync'
    );

    return await studentSync.transition(status, metadata);
  }
}
