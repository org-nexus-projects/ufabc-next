import { GraduationHistoryModel } from '@/models/GraduationHistory.js';
import type { GraduationHistory } from '@/models/GraduationHistory.js';
import { GraduationModel } from '@/models/Graduation.js';
import type { Graduation } from '@/models/Graduation.js';
import { HistoryModel } from '@/models/History.js';
import type { History } from '@/models/History.js';

import { BaseRepository } from './base-repository.js';

export type HistoryRow = {
  coefficients?: History['coefficients'] | null;
  curso: string;
  disciplinas: History['disciplinas'];
  grade?: string | null;
};

export type GraduationHistoryRow = {
  coefficients?: GraduationHistory['coefficients'] | null;
  curso: string;
  entryPeriod?: string | null;
  grade: string;
  shift?: string | null;
};

export type CrDistributionRow = {
  _id: number;
  total: number;
};

export class HistoriesRepository extends BaseRepository {
  async findLatestDisciplinasByRa(ra: number) {
    this.logger.debug({ ra }, 'Finding latest history disciplinas by ra');

    return await HistoryModel.findOne({ ra }, { _id: 0, disciplinas: 1 })
      .sort({ updatedAt: -1 })
      .lean();
  }

  async findLatestByRa(ra: number) {
    this.logger.debug({ ra }, 'Finding latest history by ra');

    return await HistoryModel.findOne({
      ra,
      disciplinas: { $ne: [] },
    })
      .sort({ updatedAt: -1 })
      .lean<HistoryRow | null>();
  }

  async findGraduation(curso: string, grade: string) {
    this.logger.debug({ curso, grade }, 'Finding graduation');

    return await GraduationModel.findOne({
      curso,
      grade,
    }).lean<Graduation | null>();
  }

  async findCrDistribution(
    year: number,
    quad: number,
    points: number,
    interval: number
  ) {
    this.logger.debug({ quad, year }, 'Finding CR distribution');

    const coefficientsKey = `coefficients.${year}.${quad}`;
    const branches = [];

    for (let bucket = 0; bucket < points; bucket++) {
      branches.push({
        case: {
          $lt: ['$value.cr_acumulado', interval * bucket],
        },
        then: interval * bucket,
      });
    }

    return await HistoryModel.aggregate<CrDistributionRow>([
      {
        $match: { [coefficientsKey]: { $exists: true } },
      },
      { $project: { value: `$${coefficientsKey}` } },
      {
        $group: {
          _id: {
            $switch: {
              branches,
              default: interval * points,
            },
          },
          total: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);
  }

  async findGraduationHistoriesByRa(ra: number) {
    this.logger.debug({ ra }, 'Finding graduation histories by ra');

    return await GraduationHistoryModel.find(
      { ra },
      {
        _id: 0,
        coefficients: 1,
        curso: 1,
        entryPeriod: 1,
        grade: 1,
        shift: 1,
      }
    ).lean<GraduationHistoryRow[]>();
  }
}
