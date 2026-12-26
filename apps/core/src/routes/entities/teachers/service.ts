import { Types } from 'mongoose';

import { EnrollmentsRepository } from '@/repositories/enrollments-repository.js';
import { SubjectModel, type Subject } from '@/models/Subject.js';
import { TeacherModel } from '@/models/Teacher.js';

type SearchResult = {
  total: number;
  data: Array<{
    _id: string;
    name: string;
    alias: string[];
  }>;
};

export async function rawReviews(teacherId: Types.ObjectId) {
  return await new EnrollmentsRepository().gradeDistributionByTeacher(
    teacherId
  );
}

export async function findOne(id: string) {
  const teacher = await TeacherModel.findOne({
    _id: id,
  }).lean<Subject & { _id: string }>();

  return teacher;
}

export async function populateWithSubject(stats: any) {
  const populatedSubject = await SubjectModel.populate(stats, '_id');
  return populatedSubject;
}

export async function searchMany(q: string) {
  const searchResults = await TeacherModel.aggregate<SearchResult>([
    {
      $match: { name: new RegExp(q, 'gi') },
    },
    {
      $facet: {
        total: [{ $count: 'total' }],
        data: [{ $limit: 10 }],
      },
    },
    {
      $addFields: {
        total: { $ifNull: [{ $arrayElemAt: ['$total.total', 0] }, 0] },
      },
    },
    {
      $project: {
        total: 1,
        data: 1,
      },
    },
  ]);
  return searchResults;
}
