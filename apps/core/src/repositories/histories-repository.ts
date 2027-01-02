import { GraduationHistoryModel } from '@/models/GraduationHistory.js';
import type { GraduationHistory } from '@/models/GraduationHistory.js';
import { GraduationModel } from '@/models/Graduation.js';
import type { Graduation } from '@/models/Graduation.js';
import { HistoryModel } from '@/models/History.js';
import type { Coefficient, History } from '@/models/History.js';
import type { HistoryDistributionType } from '@/schemas/histories.js';

import { BaseRepository } from './base-repository.js';

const DISTRIBUTION_FIELD_BY_TYPE: Record<HistoryDistributionType, string> = {
  ca: 'ca_acumulado',
  cp: 'cp_acumulado',
  cr: 'cr_acumulado',
};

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

export type CoefficientDistributionRow = {
  _id: number;
  total: number;
};

type ParserHistoryUpdate = {
  coefficient: Coefficient;
  coefficientQuad: number;
  coefficientYear: number;
  curso: string;
  disciplinas: History['disciplinas'];
  grade?: string;
  ra: number;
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

  async findDistribution(
    type: HistoryDistributionType,
    year: number,
    quad: number,
    points: number,
    interval: number
  ) {
    this.logger.debug({ quad, type, year }, 'Finding coefficient distribution');

    const coefficientsKey = `coefficients.${year}.${quad}`;
    const valueKey = `${coefficientsKey}.${DISTRIBUTION_FIELD_BY_TYPE[type]}`;
    const bucketIndex = { $ceil: { $divide: ['$value', interval] } };
    const bucketBoundary = {
      $cond: [
        { $gt: [{ $multiply: [bucketIndex, interval] }, '$value'] },
        bucketIndex,
        { $add: [bucketIndex, 1] },
      ],
    };

    return await HistoryModel.aggregate<CoefficientDistributionRow>([
      {
        $match: {
          [coefficientsKey]: { $exists: true },
          [valueKey]: { $type: 'number' },
        },
      },
      { $project: { value: `$${valueKey}` } },
      {
        $group: {
          _id: {
            $min: [
              interval * points,
              { $multiply: [bucketBoundary, interval] },
            ],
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

  async saveGraduationHistoryFromParser({
    coefficient,
    coefficientQuad,
    coefficientYear,
    curso,
    disciplinas,
    entryPeriod,
    grade,
    ra,
    shift,
  }: ParserHistoryUpdate & { entryPeriod: string; shift: string }) {
    this.logger.debug({ ra }, 'Saving graduation history from parser');

    const coefficientsKey = `coefficients.${coefficientYear}.${coefficientQuad}`;
    return await GraduationHistoryModel.findOneAndUpdate(
      { curso, ra },
      {
        $set: {
          [coefficientsKey]: coefficient,
          curso,
          disciplinas,
          entryPeriod,
          grade,
          ra,
          shift,
        },
      },
      { upsert: true }
    );
  }

  async saveHistoryFromParser({
    coefficient,
    coefficientQuad,
    coefficientYear,
    curso,
    disciplinas,
    grade,
    ra,
  }: ParserHistoryUpdate) {
    this.logger.debug({ ra }, 'Saving history from parser');

    const coefficientsKey = `coefficients.${coefficientYear}.${coefficientQuad}`;
    return await HistoryModel.findOneAndUpdate(
      { curso, ra },
      {
        $set: {
          [coefficientsKey]: coefficient,
          curso,
          disciplinas,
          grade,
          ra,
        },
      },
      { upsert: true }
    );
  }
}
