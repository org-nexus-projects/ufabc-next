import { db } from '@next/db/models';
import type { StudentSyncDocument } from '@next/db/models';

import { BaseRepository } from './base-repository.js';

export class StudentSyncRepository extends BaseRepository {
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
}
