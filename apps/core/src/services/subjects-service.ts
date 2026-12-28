import { Types } from 'mongoose';

import { ReviewStatsDomain } from '@/domains/review-stats-domain.js';
import { SubjectNotFound } from '@/errors/custom-errors.js';
import { ReviewMapper } from '@/mappers/review-mapper.js';
import { SubjectMapper } from '@/mappers/subject-mapper.js';
import { SubjectsRepository } from '@/repositories/subjects-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class SubjectsService extends BaseService {
  private readonly reviewMapper: ReviewMapper;
  private readonly reviewStatsDomain: ReviewStatsDomain;
  private readonly subjectMapper: SubjectMapper;
  private readonly subjectsRepository: SubjectsRepository;

  constructor(context: AppContext) {
    super(context);
    this.reviewMapper = new ReviewMapper();
    this.reviewStatsDomain = new ReviewStatsDomain();
    this.subjectMapper = new SubjectMapper();
    this.subjectsRepository = new SubjectsRepository(context);
  }

  async search(q: string) {
    const result = await this.subjectsRepository.search(q);
    return this.subjectMapper.toSearchResponse(result);
  }

  async findReviews(subjectId: string) {
    const subject = await this.subjectsRepository.findById(subjectId);

    if (subject === null) {
      throw new SubjectNotFound();
    }

    const stats = await this.subjectsRepository.findReviewsBySubject(
      new Types.ObjectId(subjectId)
    );
    this.reviewStatsDomain.addCrMedio(stats);
    const general = this.reviewStatsDomain.buildGeneral(stats);

    return this.reviewMapper.toSubjectReviewResponse(subject, general, stats);
  }
}
