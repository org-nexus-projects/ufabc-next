import { Types } from 'mongoose';

import { ReviewStatsDomain } from '@/domains/review-stats-domain.js';
import { TeacherNotFound } from '@/errors/custom-errors.js';
import { ReviewMapper } from '@/mappers/review-mapper.js';
import { TeacherMapper } from '@/mappers/teacher-mapper.js';
import { TeachersRepository } from '@/repositories/teachers-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class TeachersService extends BaseService {
  private readonly reviewMapper: ReviewMapper;
  private readonly reviewStatsDomain: ReviewStatsDomain;
  private readonly teacherMapper: TeacherMapper;
  private readonly teachersRepository: TeachersRepository;

  constructor(context: AppContext) {
    super(context);
    this.reviewMapper = new ReviewMapper();
    this.reviewStatsDomain = new ReviewStatsDomain();
    this.teacherMapper = new TeacherMapper();
    this.teachersRepository = new TeachersRepository(context);
  }

  async search(q: string) {
    const result = await this.teachersRepository.search(q);
    return this.teacherMapper.toSearchResponse(result);
  }

  async findReviews(teacherId: string) {
    const teacher = await this.teachersRepository.findById(teacherId);

    if (teacher === null) {
      throw new TeacherNotFound();
    }

    const stats = await this.teachersRepository.findReviewsByTeacher(
      new Types.ObjectId(teacherId)
    );
    this.reviewStatsDomain.addCrMedio(stats);
    const general = this.reviewStatsDomain.buildGeneral(stats);

    return this.reviewMapper.toTeacherReviewResponse(teacher, general, stats);
  }
}
