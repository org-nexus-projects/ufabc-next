import { StatsMapper } from '@/mappers/stats-mapper.js';
import { StatsRepository } from '@/repositories/stats-repository.js';
import type { StatsListQuery } from '@/schemas/v2/stats.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class StatsService extends BaseService {
  private readonly mapper: StatsMapper;
  private readonly statsRepository: StatsRepository;

  constructor(context: AppContext) {
    super(context);
    this.mapper = new StatsMapper();
    this.statsRepository = new StatsRepository(context);
  }

  async getUsage(season: string) {
    const usage = await this.statsRepository.findUsage(season);
    return this.mapper.toUsageResponse(usage);
  }

  async getOverview(season: string) {
    const overview = await this.statsRepository.findOverview(season);
    return this.mapper.toOverviewResponse(overview);
  }

  async listClasses(query: StatsListQuery) {
    const result = await this.statsRepository.findClassesPage(query);
    return this.mapper.toClassesResponse(result);
  }

  async listSubjects(query: StatsListQuery) {
    const result = await this.statsRepository.findSubjectsPage(query);
    return this.mapper.toSubjectsResponse(result);
  }

  async listCourses(query: StatsListQuery) {
    const result = await this.statsRepository.findCoursesPage(query);
    return this.mapper.toCoursesResponse(result);
  }
}
