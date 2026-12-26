import { TeacherSummaryMapper } from '@/mappers/teacher-summary-mapper.js';
import { SummariesRepository } from '@/repositories/summaries-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class TeacherSummaryService extends BaseService {
  private readonly mapper = new TeacherSummaryMapper();
  private readonly summariesRepository: SummariesRepository;

  constructor(context: AppContext) {
    super(context);
    this.summariesRepository = new SummariesRepository(context);
  }

  async findLatest(teacherId: string) {
    const summary =
      await this.summariesRepository.findLatestActiveByTeacher(teacherId);

    if (!summary) {
      this.logger.debug({ teacherId }, 'no active summary found for teacher');
      return null;
    }

    return this.mapper.toResponse(summary);
  }
}
