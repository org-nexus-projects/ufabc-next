import { HistoryModel } from '@/models/History.js';

import { BaseRepository } from './base-repository.js';

export class HistoriesRepository extends BaseRepository {
  async findLatestDisciplinasByRa(ra: number) {
    this.logger.debug({ ra }, 'Finding latest history disciplinas by ra');

    return await HistoryModel.findOne({ ra }, { _id: 0, disciplinas: 1 })
      .sort({ updatedAt: -1 })
      .lean();
  }
}
