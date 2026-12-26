import type { Types } from 'mongoose';

import { EnrollmentModel } from '@/models/Enrollment.js';

import { BaseRepository } from './base-repository.js';
import type { BaseRepositoryOptions } from './base-repository.js';

export type EnrollmentsRepositoryOptions = BaseRepositoryOptions & {
  model?: typeof EnrollmentModel;
};

export class EnrollmentsRepository extends BaseRepository {
  private readonly model: typeof EnrollmentModel;

  constructor({ model, ...options }: EnrollmentsRepositoryOptions = {}) {
    super(options);
    this.model = model ?? EnrollmentModel;
  }

  async gradeDistributionByTeacher(teacherId: Types.ObjectId) {
    this.logger.debug(
      { teacherId: String(teacherId) },
      'Aggregating grade distribution'
    );

    return await this.model.aggregate<any>([
      {
        $match: {
          mainTeacher: teacherId,
          conceito: { $in: ['A', 'B', 'C', 'D', 'O', 'F'] },
        },
      },
      {
        $group: {
          _id: {
            conceito: '$conceito',
            subject: '$subject',
          },
          cr_medio: { $avg: '$cr_acumulado' },
          count: { $sum: 1 },
          eadCount: {
            $sum: {
              $cond: [
                {
                  $in: [
                    '$season',
                    [
                      '2020:1',
                      '2020:2',
                      '2020:3',
                      '2021:1',
                      '2021:2',
                      '2021:3',
                      '2022:1',
                      '2022:2',
                    ],
                  ],
                },
                1,
                0,
              ],
            },
          },
          crs: { $push: '$cr_acumulado' },
          weight: {
            $first: {
              $switch: {
                branches: [
                  { case: { $eq: ['$conceito', 'A'] }, then: 4 },
                  { case: { $eq: ['$conceito', 'B'] }, then: 3 },
                  { case: { $eq: ['$conceito', 'C'] }, then: 2 },
                  { case: { $eq: ['$conceito', 'D'] }, then: 1 },
                  { case: { $eq: ['$conceito', 'O'] }, then: 0 },
                  { case: { $eq: ['$conceito', 'F'] }, then: 0 },
                ],
                default: null,
              },
            },
          },
        },
      },
      {
        $addFields: {
          crs: {
            $filter: {
              input: '$crs',
              as: 'd',
              cond: { $ne: ['$$d', null] },
            },
          },
        },
      },
      {
        $project: {
          _id: 1,
          cr_medio: 1,
          count: 1,
          eadCount: 1,
          weight: 1,
          crs: 1,
          amount: { $size: '$crs' },
        },
      },
      {
        $group: {
          _id: '$_id.subject',
          distribution: {
            $push: {
              conceito: '$_id.conceito',
              weight: '$weight',
              count: '$count',
              eadCount: '$eadCount',
              cr_medio: '$cr_medio',
              numeric: { $multiply: ['$amount', '$cr_medio'] },
              numericWeight: { $multiply: ['$amount', '$weight'] },
              amount: '$amount',
            },
          },
          numericWeight: { $sum: { $multiply: ['$amount', '$weight'] } },
          numeric: { $sum: { $multiply: ['$amount', '$cr_medio'] } },
          amount: { $sum: '$amount' },
          count: { $sum: '$count' },
          eadCount: { $sum: '$eadCount' },
        },
      },
      {
        $project: {
          distribution: 1,
          numericWeight: 1,
          numeric: 1,
          amount: 1,
          count: 1,
          eadCount: 1,
          cr_professor: {
            $cond: [
              { $eq: ['$amount', 0] },
              'N/A',
              { $divide: ['$numericWeight', '$amount'] },
            ],
          },
        },
      },
    ]);
  }
}
