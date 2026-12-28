import { Types } from 'mongoose';

import type { Concept } from '@/models/History.js';
import { EnrollmentModel } from '@/models/Enrollment.js';
import { SubjectModel, type Subject } from '@/models/Subject.js';
import { TeacherModel, type Teacher } from '@/models/Teacher.js';

import { BaseRepository } from './base-repository.js';

export type TeacherReviewDistribution = {
  amount: number;
  conceito: Concept;
  count: number;
  cr_medio?: number;
  eadCount?: number;
  numeric: number;
  numericWeight: number;
  weight?: number;
};

type LeanSubject = Pick<Subject, 'name'> & { _id: Types.ObjectId };
type LeanTeacher = Pick<Teacher, 'name'> & { _id: Types.ObjectId };

export type TeacherReviewStat = {
  _id: LeanSubject;
  amount: number;
  count: number;
  cr_medio: number;
  cr_professor: number | string;
  distribution: TeacherReviewDistribution[];
  eadCount: number;
  numeric: number;
  numericWeight: number;
};

type TeacherSearchResult = {
  total: number;
  data: LeanTeacher[];
};

const EAD_SEASONS = [
  '2020:1',
  '2020:2',
  '2020:3',
  '2021:1',
  '2021:2',
  '2021:3',
  '2022:1',
  '2022:2',
];

export class TeachersRepository extends BaseRepository {
  async search(q: string) {
    this.logger.debug({ q }, 'Searching teachers');

    const [result] = await TeacherModel.aggregate<TeacherSearchResult>([
      { $match: { name: new RegExp(q, 'gi') } },
      {
        $facet: {
          total: [{ $count: 'total' }],
          data: [{ $limit: 10 }, { $project: { _id: 1, name: 1 } }],
        },
      },
      {
        $addFields: {
          total: { $ifNull: [{ $arrayElemAt: ['$total.total', 0] }, 0] },
        },
      },
      { $project: { total: 1, data: 1 } },
    ]);

    return result ?? { data: [], total: 0 };
  }

  async findById(teacherId: string) {
    this.logger.debug({ teacherId }, 'Finding teacher by id');

    return await TeacherModel.findById(teacherId)
      .select('_id name')
      .lean<LeanTeacher>();
  }

  async findReviewsByTeacher(teacherId: Types.ObjectId) {
    this.logger.debug({ teacherId }, 'Finding reviews by teacher');

    const rawStats = await EnrollmentModel.aggregate<TeacherReviewStat>([
      {
        $match: {
          conceito: { $in: ['A', 'B', 'C', 'D', 'O', 'F'] },
          mainTeacher: teacherId,
        },
      },
      {
        $group: {
          _id: {
            conceito: '$conceito',
            subject: '$subject',
          },
          count: { $sum: 1 },
          cr_medio: { $avg: '$cr_acumulado' },
          crs: { $push: '$cr_acumulado' },
          eadCount: {
            $sum: { $cond: [{ $in: ['$season', EAD_SEASONS] }, 1, 0] },
          },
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
              as: 'd',
              cond: { $ne: ['$$d', null] },
              input: '$crs',
            },
          },
        },
      },
      {
        $project: {
          _id: 1,
          amount: { $size: '$crs' },
          count: 1,
          cr_medio: 1,
          crs: 1,
          eadCount: 1,
          weight: 1,
        },
      },
      {
        $group: {
          _id: '$_id.subject',
          amount: { $sum: '$amount' },
          count: { $sum: '$count' },
          distribution: {
            $push: {
              amount: '$amount',
              conceito: '$_id.conceito',
              count: '$count',
              cr_medio: '$cr_medio',
              eadCount: '$eadCount',
              numeric: { $multiply: ['$amount', '$cr_medio'] },
              numericWeight: { $multiply: ['$amount', '$weight'] },
              weight: '$weight',
            },
          },
          eadCount: { $sum: '$eadCount' },
          numeric: { $sum: { $multiply: ['$amount', '$cr_medio'] } },
          numericWeight: { $sum: { $multiply: ['$amount', '$weight'] } },
        },
      },
      {
        $project: {
          amount: 1,
          count: 1,
          cr_professor: {
            $cond: [
              { $eq: ['$amount', 0] },
              'N/A',
              { $divide: ['$numericWeight', '$amount'] },
            ],
          },
          distribution: 1,
          eadCount: 1,
          numeric: 1,
          numericWeight: 1,
        },
      },
    ]);

    const populated = await SubjectModel.populate(rawStats, {
      path: '_id',
      select: '_id name',
    });

    return populated as unknown as TeacherReviewStat[];
  }
}
