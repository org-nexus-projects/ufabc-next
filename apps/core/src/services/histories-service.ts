import { calculateCoefficients, lastQuad } from '@next/utils';

import { HistoryNotFound } from '@/errors/custom-errors.js';
import { HistoryMapper } from '@/mappers/history-mapper.js';
import { HistoriesRepository } from '@/repositories/histories-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

const CR_DISTRIBUTION_POINTS = 40;
const CR_DISTRIBUTION_INTERVAL = 4 / CR_DISTRIBUTION_POINTS;

export class HistoriesService extends BaseService {
  private readonly historiesRepository: HistoriesRepository;
  private readonly mapper: HistoryMapper;

  constructor(context: AppContext) {
    super(context);
    this.historiesRepository = new HistoriesRepository(context);
    this.mapper = new HistoryMapper();
  }

  async listCoefficients(ra: number) {
    const history = await this.historiesRepository.findLatestByRa(ra);

    if (history === null) {
      throw new HistoryNotFound();
    }

    let coefficients = history.coefficients;
    if (!coefficients) {
      let graduation = null;
      if (history.curso && history.grade) {
        graduation = await this.historiesRepository.findGraduation(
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
    const rows = await this.historiesRepository.findCrDistribution(
      year,
      quad,
      CR_DISTRIBUTION_POINTS,
      CR_DISTRIBUTION_INTERVAL
    );

    return this.mapper.toCrDistributionResponse(rows);
  }

  async listGraduations(ra: number) {
    const histories =
      await this.historiesRepository.findGraduationHistoriesByRa(ra);

    return this.mapper.toGraduationHistoriesResponse(histories);
  }
}
