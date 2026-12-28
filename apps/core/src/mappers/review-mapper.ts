import type { GeneralReview } from '@/domains/review-stats-domain.js';
import { SubjectMapper } from '@/mappers/subject-mapper.js';
import { TeacherMapper } from '@/mappers/teacher-mapper.js';
import type {
  ReviewDistribution,
  SubjectReviewStat,
} from '@/repositories/subjects-repository.js';
import type {
  TeacherReviewDistribution,
  TeacherReviewStat,
} from '@/repositories/teachers-repository.js';

type DistributionInput = ReviewDistribution | TeacherReviewDistribution;

export class ReviewMapper {
  private readonly subjectMapper: SubjectMapper;
  private readonly teacherMapper: TeacherMapper;

  constructor() {
    this.subjectMapper = new SubjectMapper();
    this.teacherMapper = new TeacherMapper();
  }

  toSubjectReviewResponse(
    subject: { _id: { toString: () => string }; name: string },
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
      subject: this.subjectMapper.toResponse(subject),
    };
  }

  toTeacherReviewResponse(
    teacher: { _id: { toString: () => string }; name: string },
    general: GeneralReview,
    specific: TeacherReviewStat[]
  ) {
    const mappedSpecific = [];
    for (const stat of specific) {
      mappedSpecific.push({
        _id: this.subjectMapper.toResponse(stat._id),
        count: stat.count,
        distribution: this.toDistribution(stat.distribution),
        eadCount: stat.eadCount,
      });
    }

    return {
      general: this.toGeneralResponse(general),
      specific: mappedSpecific,
      teacher: this.teacherMapper.toResponse(teacher),
    };
  }

  private toDistribution(distributions: DistributionInput[]) {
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
