import { calculateCoefficients, lastQuad } from '@next/utils';

import { HistoryNotFound } from '@/errors/custom-errors.js';
import { PerformanceMapper } from '@/mappers/performance-mapper.js';
import { PerformanceRepository } from '@/repositories/performance-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

const CR_DISTRIBUTION_POINTS = 40;
const CR_DISTRIBUTION_INTERVAL = 4 / CR_DISTRIBUTION_POINTS;

export class PerformanceService extends BaseService {
  private readonly mapper: PerformanceMapper;
  private readonly performanceRepository: PerformanceRepository;

  constructor(context: AppContext) {
    super(context);
    this.mapper = new PerformanceMapper();
    this.performanceRepository = new PerformanceRepository(context);
  }

  async listCoefficients(ra: number) {
    const history = await this.performanceRepository.findLatestHistoryByRa(ra);

    if (history === null) {
      throw new HistoryNotFound();
    }

    let coefficients = history.coefficients;
    if (!coefficients) {
      let graduation = null;
      if (history.curso && history.grade) {
        graduation = await this.performanceRepository.findGraduation(
          history.curso,
          history.grade
        );
      }

      const components = [];
      for (const disciplina of history.disciplinas ?? []) {
        components.push({
          ...disciplina,
          conceito: disciplina.conceito ?? '-',
          situacao: disciplina.situacao ?? '',
        });
      }

      coefficients = calculateCoefficients(components, graduation);
    }

    return this.mapper.toCoefficientHistoryResponse(coefficients);
  }

  async getCrDistribution() {
    const { year, quad } = lastQuad();
    const rows = await this.performanceRepository.findCrDistribution(
      year,
      quad,
      CR_DISTRIBUTION_POINTS,
      CR_DISTRIBUTION_INTERVAL
    );

    return this.mapper.toCrDistributionResponse(rows);
  }

  async listGraduations(ra: number) {
    const histories =
      await this.performanceRepository.findGraduationHistoriesByRa(ra);

    return this.mapper.toGraduationHistoriesResponse(histories);
  }
}
