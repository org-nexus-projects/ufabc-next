import { Types } from 'mongoose';

import { SummaryModel } from '@/models/Summary.js';
import type { Summary } from '@/models/Summary.js';

import { BaseRepository } from './base-repository.js';

export type NewSummary = Omit<
  Summary,
  'teacher' | 'subject' | 'status' | 'createdAt' | 'updatedAt'
> & {
  teacher: string;
};

export class SummariesRepository extends BaseRepository {
  async findLatestActiveByTeacher(teacherId: string) {
    this.logger.debug({ teacherId }, 'Finding latest active summary');

    return await SummaryModel.findOne({
      status: 'active',
      subject: null,
      teacher: new Types.ObjectId(teacherId),
    })
      .sort({ createdAt: -1 })
      .lean();
  }

  async create(summary: NewSummary) {
    this.logger.debug({ teacherId: summary.teacher }, 'Creating summary');

    return await SummaryModel.create(summary);
  }

  async deactivateOthers(teacherId: string, keepSummaryId: Types.ObjectId) {
    this.logger.debug({ teacherId }, 'Deactivating previous summaries');

    return await SummaryModel.updateMany(
      {
        _id: { $ne: keepSummaryId },
        status: 'active',
        subject: null,
        teacher: new Types.ObjectId(teacherId),
      },
      { $set: { status: 'inactive' } }
    );
  }
}
