import { Types } from 'mongoose';

import { NO_TEACHER_SENTINELS } from '@/constants.js';
import type { Concept } from '@/models/History.js';
import { EnrollmentModel } from '@/models/Enrollment.js';
import { SubjectModel, type Subject } from '@/models/Subject.js';
import { TeacherModel, type Teacher } from '@/models/Teacher.js';
import {
  findBestLevenshteinMatch,
  normalizeName,
  setTeacherCacheEntry,
} from '@/utils/teacher-matching.js';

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
  _id: LeanSubject | null;
  amount: number;
  count: number;
  cr_medio: number;
  cr_professor: number | string;
  distribution: TeacherReviewDistribution[];
  eadCount: number;
  numeric: number;
  numericWeight: number;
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

const teacherCache = new Map<string, Types.ObjectId | null>();

export class TeachersRepository extends BaseRepository {
  async findByExternalKey(externalKey: string) {
    this.logger.debug({ externalKey }, 'Finding teacher by external key');

    return await TeacherModel.findOne({ externalKey });
  }

  async findBySiape(siape: string) {
    this.logger.debug({ siape }, 'Finding teacher by siape');

    return await TeacherModel.findOne({ siape });
  }

  async createTeacher(data: Partial<Teacher>) {
    this.logger.debug({ name: data.name }, 'Creating teacher');

    return await TeacherModel.create(data);
  }

  async findUnlinkedTeachers() {
    this.logger.debug('Finding unlinked teachers');

    return await TeacherModel.find({ externalKey: null });
  }

  async updateTeacher(
    teacherId: Types.ObjectId,
    data: {
      addAliases?: string[];
      externalKey?: string;
      name?: string;
      siape?: string;
    }
  ) {
    this.logger.debug({ teacherId }, 'Updating teacher');

    const setFields: Partial<Pick<Teacher, 'externalKey' | 'name' | 'siape'>> =
      {};
    if (data.name !== undefined) {
      setFields.name = data.name;
    }
    if (data.siape !== undefined) {
      setFields.siape = data.siape;
    }
    if (data.externalKey !== undefined) {
      setFields.externalKey = data.externalKey;
    }

    const update: {
      $addToSet?: { alias: { $each: string[] } };
      $set?: Partial<Pick<Teacher, 'externalKey' | 'name' | 'siape'>>;
    } = {};
    if (Object.keys(setFields).length > 0) {
      update.$set = setFields;
    }
    if (data.addAliases !== undefined && data.addAliases.length > 0) {
      update.$addToSet = { alias: { $each: data.addAliases } };
    }

    return await TeacherModel.findByIdAndUpdate(teacherId, update, {
      new: true,
    });
  }

  async findOrCreateByName(name: string | null): Promise<Types.ObjectId | null> {
    if (!name) {
      return null;
    }

    const normalizedName = normalizeName(name);
    if (NO_TEACHER_SENTINELS.includes(normalizedName)) {
      return null;
    }

    if (teacherCache.has(normalizedName)) {
      return teacherCache.get(normalizedName) ?? null;
    }

    this.logger.debug({ name: normalizedName }, 'Finding teacher by name');
    const teacher = await TeacherModel.findOne({
      $or: [{ name: normalizedName }, { alias: normalizedName }],
    });

    if (teacher) {
      if (!teacher.alias.includes(normalizedName)) {
        await TeacherModel.findByIdAndUpdate(teacher._id, {
          $addToSet: {
            alias: { $each: [normalizedName, name.toLowerCase()] },
          },
        });
      }
      setTeacherCacheEntry(teacherCache, normalizedName, teacher._id);
      return teacher._id;
    }

    const allTeachers = await TeacherModel.find({});
    const levMatch = findBestLevenshteinMatch(name, allTeachers);
    if (levMatch) {
      setTeacherCacheEntry(teacherCache, normalizedName, levMatch._id);
      return levMatch._id;
    }

    this.logger.debug({ name: normalizedName }, 'Creating teacher');
    const newTeacher = await TeacherModel.create({
      alias: [normalizedName, name.toLowerCase()],
      name,
    });
    setTeacherCacheEntry(teacherCache, normalizedName, newTeacher._id);
    return newTeacher._id;
  }

  async search(q: string) {
    this.logger.debug({ q }, 'Searching teachers');

    return await TeacherModel.aggregate<LeanTeacher>([
      { $match: { name: new RegExp(q, 'gi') } },
      { $limit: 10 },
      { $project: { _id: 1, name: 1 } },
    ]);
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
