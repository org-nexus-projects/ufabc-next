import { calculateCoefficients, lastQuad } from '@next/utils';

import { HistoryNotFound } from '@/errors/custom-errors.js';
import { HistoryMapper } from '@/mappers/history-mapper.js';
import { HistoriesRepository } from '@/repositories/histories-repository.js';
import type { HistoryDistributionType } from '@/schemas/v2/histories.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

const DISTRIBUTION_POINTS = 40;
const DISTRIBUTION_INTERVAL = 4 / DISTRIBUTION_POINTS;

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

  async getDistribution(type: HistoryDistributionType) {
    const { year, quad } = lastQuad();
    const rows = await this.historiesRepository.findDistribution(
      type,
      year,
      quad,
      DISTRIBUTION_POINTS,
      DISTRIBUTION_INTERVAL
    );

    return this.mapper.toDistributionResponse(rows);
  }

  async listGraduations(ra: number) {
    const histories =
      await this.historiesRepository.findGraduationHistoriesByRa(ra);

    return this.mapper.toGraduationHistoriesResponse(histories);
  }
}
