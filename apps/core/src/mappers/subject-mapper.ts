import type { Types } from 'mongoose';

import type { GeneralReview } from '@/domains/review-stats-domain.js';
import { TeacherMapper } from '@/mappers/teacher-mapper.js';
import type { Subject } from '@/models/Subject.js';
import type {
  ReviewDistribution,
  SubjectReviewStat,
} from '@/repositories/subjects-repository.js';

type LeanSubject = Pick<Subject, 'name'> & { _id: Types.ObjectId };

type SubjectSearchResult = {
  data: LeanSubject[];
  total: number;
};

export class SubjectMapper {
  private readonly teacherMapper: TeacherMapper;

  constructor() {
    this.teacherMapper = new TeacherMapper();
  }

  toResponse(subject: LeanSubject) {
    return {
      _id: subject._id.toString(),
      name: subject.name,
    };
  }

  toSearchResponse(result: SubjectSearchResult) {
    const data = [];
    for (const subject of result.data) {
      data.push(this.toResponse(subject));
    }

    return { data, total: result.total };
  }

  toReviewsResponse(
    subject: LeanSubject,
    general: GeneralReview,
    specific: SubjectReviewStat[]
  ) {
    const mappedSpecific = [];
    for (const stat of specific) {
      mappedSpecific.push({
        _id: {
          mainTeacher:
            stat._id.mainTeacher === null
              ? null
              : stat._id.mainTeacher.toString(),
        },
        count: stat.count,
        cr_professor: stat.cr_professor,
        cr_medio: stat.cr_medio,
        distribution: this.toDistribution(stat.distribution),
        teacher: stat.teacher
          ? this.teacherMapper.toResponse(stat.teacher)
          : null,
      });
    }

    return {
      general: this.toGeneralResponse(general),
      specific: mappedSpecific,
      subject: this.toResponse(subject),
    };
  }

  private toDistribution(distributions: ReviewDistribution[]) {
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
