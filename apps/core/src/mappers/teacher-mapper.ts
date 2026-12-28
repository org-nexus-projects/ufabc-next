import type { Types } from 'mongoose';

import type { GeneralReview } from '@/domains/review-stats-domain.js';
import type { Subject } from '@/models/Subject.js';
import type { Teacher } from '@/models/Teacher.js';
import type {
  TeacherReviewDistribution,
  TeacherReviewStat,
} from '@/repositories/teachers-repository.js';

type LeanTeacher = Pick<Teacher, 'name'> & { _id: Types.ObjectId };
type LeanSubject = Pick<Subject, 'name'> & { _id: Types.ObjectId };

type TeacherSearchResult = {
  data: LeanTeacher[];
  total: number;
};

export class TeacherMapper {
  toResponse(teacher: LeanTeacher) {
    return {
      _id: teacher._id.toString(),
      name: teacher.name,
    };
  }

  toSearchResponse(result: TeacherSearchResult) {
    const data = [];
    for (const teacher of result.data) {
      data.push(this.toResponse(teacher));
    }

    return { data, total: result.total };
  }

  toReviewsResponse(
    teacher: LeanTeacher,
    general: GeneralReview,
    specific: TeacherReviewStat[]
  ) {
    const mappedSpecific = [];
    for (const stat of specific) {
      mappedSpecific.push({
        _id: this.toSubjectResponse(stat._id),
        count: stat.count,
        distribution: this.toDistribution(stat.distribution),
        eadCount: stat.eadCount,
      });
    }

    return {
      general: this.toGeneralResponse(general),
      specific: mappedSpecific,
      teacher: this.toResponse(teacher),
    };
  }

  private toSubjectResponse(subject: LeanSubject) {
    return {
      _id: subject._id.toString(),
      name: subject.name,
    };
  }

  private toDistribution(distributions: TeacherReviewDistribution[]) {
    const data = [];
    for (const distribution of distributions) {
      data.push({
        conceito: distribution.conceito,
        count: distribution.count,
        cr_medio: distribution.cr_medio ?? null,
        eadCount: distribution.eadCount ?? null,
      });
    }

    return data;
  }

  private toGeneralResponse(general: GeneralReview) {
    return {
      count: general.count,
      distribution: general.distribution,
      eadCount: general.eadCount,
    };
  }
}
