import { Types } from 'mongoose';

import { SummaryModel } from '@/models/Summary.js';
import type { Summary } from '@/models/Summary.js';
import type { AppContext } from '@/utils/context.js';

import { BaseRepository } from './base-repository.js';

export type SummariesRepositoryOptions = {
  model?: typeof SummaryModel;
};

export type NewSummary = Omit<
  Summary,
  'teacher' | 'subject' | 'status' | 'createdAt' | 'updatedAt'
> & {
  teacher: string;
};

export class SummariesRepository extends BaseRepository {
  private readonly model: typeof SummaryModel;

  constructor(context: AppContext, options: SummariesRepositoryOptions = {}) {
    super(context);
    this.model = options.model ?? SummaryModel;
  }

  async findLatestActiveByTeacher(teacherId: string) {
    this.logger.debug({ teacherId }, 'Finding latest active summary');

    return await this.model
      .findOne({
        status: 'active',
        subject: null,
        teacher: new Types.ObjectId(teacherId),
      })
      .sort({ createdAt: -1 })
      .select('newestComment')
      .lean();
  }

  async create(summary: NewSummary) {
    this.logger.debug({ teacherId: summary.teacher }, 'Creating summary');

    return await this.model.create(summary);
  }

  async deactivateOthers(teacherId: string, keepSummaryId: Types.ObjectId) {
    this.logger.debug({ teacherId }, 'Deactivating previous summaries');

    return await this.model.updateMany(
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
