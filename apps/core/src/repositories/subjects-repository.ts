import { camelCase, startCase } from 'lodash-es';
import { Types } from 'mongoose';

import type { Concept } from '@/models/History.js';
import { EnrollmentModel } from '@/models/Enrollment.js';
import {
  SubjectModel,
  type Subject,
  type SubjectDocument,
} from '@/models/Subject.js';
import { TeacherModel, type Teacher } from '@/models/Teacher.js';

import { BaseRepository } from './base-repository.js';

export type ReviewDistribution = {
  amount: number;
  conceito: Concept;
  count: number;
  cr_medio?: number;
  cr_professor?: number | string;
  eadCount?: number;
  numeric: number;
  numericWeight: number;
  weight?: number;
};

type LeanSubject = Pick<Subject, 'name'> & { _id: Types.ObjectId };
type LeanTeacher = Pick<Teacher, 'name'> & { _id: Types.ObjectId };

export type SubjectReviewStat = {
  _id: {
    mainTeacher: Types.ObjectId | null;
  };
  amount: number;
  count: number;
  cr_medio: number;
  cr_professor: number | string;
  distribution: ReviewDistribution[];
  numeric: number;
  numericWeight: number;
  teacher: LeanTeacher | null;
};

export class SubjectsRepository extends BaseRepository {
  async findOrCreateByNameAndCode(
    name: string,
    credits: number,
    subjectCode: string
  ): Promise<SubjectDocument> {
    this.logger.debug(
      { name, subjectCode },
      'Finding or creating subject by name and code'
    );

    const subjectWithCode = await SubjectModel.findOne({
      uf_subject_code: subjectCode,
    });
    if (subjectWithCode) {
      return subjectWithCode;
    }

    const search = startCase(camelCase(name));
    const subjectWithName = await SubjectModel.findOne({ search });
    if (subjectWithName) {
      subjectWithName.uf_subject_code.push(subjectCode);
      await subjectWithName.save();
      return subjectWithName;
    }

    return await SubjectModel.create({
      name,
      creditos: credits,
      uf_subject_code: [subjectCode],
      search,
    });
  }

  async search(q: string) {
    this.logger.debug({ q }, 'Searching subjects');

    return await SubjectModel.aggregate<LeanSubject>([
      {
        $match: { search: new RegExp(q, 'gi') },
      },
      { $limit: 10 },
      { $project: { _id: 1, name: 1 } },
    ]);
  }

  async findById(subjectId: string) {
    this.logger.debug({ subjectId }, 'Finding subject by id');

    return await SubjectModel.findById(subjectId)
      .select('_id name')
      .lean<LeanSubject>();
  }

  async findByNameOrCode(name: string, code: string) {
    this.logger.debug({ code, name }, 'Finding subjects by name or code');

    return await SubjectModel.find({
      $or: [
        { search: startCase(camelCase(name)) },
        { uf_subject_code: code },
      ],
    })
      .select('_id name')
      .lean<LeanSubject[]>();
  }

  async findReviewsBySubject(subjectId: Types.ObjectId) {
    this.logger.debug({ subjectId }, 'Finding reviews by subject');

    const rawStats = await EnrollmentModel.aggregate<SubjectReviewStat>([
      {
        $match: {
          conceito: { $in: ['A', 'B', 'C', 'D', 'O', 'F'] },
          subject: subjectId,
        },
      },
      {
        $group: {
          _id: {
            conceito: '$conceito',
            mainTeacher: '$mainTeacher',
            subject: '$subject',
          },
          count: { $sum: 1 },
          cr_medio: { $avg: '$cr_acumulado' },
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
          weight: 1,
        },
      },
      {
        $group: {
          _id: { mainTeacher: '$_id.mainTeacher' },
          amount: { $sum: '$amount' },
          count: { $sum: '$count' },
          distribution: {
            $push: {
              amount: '$amount',
              conceito: '$_id.conceito',
              count: '$count',
              cr_medio: '$cr_medio',
              numeric: { $multiply: ['$amount', '$cr_medio'] },
              numericWeight: { $multiply: ['$amount', '$weight'] },
              weight: '$weight',
            },
          },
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
          numeric: 1,
          numericWeight: 1,
          teacher: '$_id.mainTeacher',
        },
      },
    ]);

    const populated = await TeacherModel.populate(rawStats, {
      path: 'teacher',
      select: '_id name',
    });

    return populated as unknown as SubjectReviewStat[];
  }
}
