import { lastQuad } from '@next/utils';

import {
  CoefficientsDomain,
  type CoefficientComponent,
  type CourseRequirements,
} from '@/domains/coefficients-domain.js';
import { HistoryNotFound } from '@/errors/custom-errors.js';
import { HistoryMapper } from '@/mappers/history-mapper.js';
import type { Graduation } from '@/models/Graduation.js';
import type { History } from '@/models/History.js';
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

    if (history.coefficients) {
      return this.mapper.toCoefficientHistoryResponse(history.coefficients);
    }

    let graduation = null;
    if (history.curso && history.grade) {
      graduation = await this.historiesRepository.findGraduation(
        history.curso,
        history.grade
      );
    }

    const components = this.toCoefficientComponents(history.disciplinas ?? []);
    const requirements = this.toCourseRequirements(graduation);
    const coefficients = new CoefficientsDomain().calculateHistoryBySeason(
      components,
      requirements
    );

    return this.mapper.toComputedCoefficientHistoryResponse(coefficients);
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

  private toCoefficientComponents(
    disciplinas: History['disciplinas']
  ): CoefficientComponent[] {
    const components: CoefficientComponent[] = [];

    for (const disciplina of disciplinas) {
      components.push({
        category: this.toCoefficientCategory(disciplina.categoria),
        credits: disciplina.creditos,
        grade: disciplina.conceito ?? null,
        name: disciplina.disciplina,
        period: disciplina.periodo,
        status: this.toCoefficientStatus(disciplina.situacao),
        year: String(disciplina.ano),
      });
    }

    return components;
  }

  private toCoefficientCategory(
    categoria: string | null | undefined
  ): CoefficientComponent['category'] {
    switch (categoria) {
      case 'free':
      case 'Livre Escolha':
        return 'free';
      case 'limited':
      case 'Opção Limitada':
        return 'limited';
      case 'mandatory':
      case 'Obrigatória':
        return 'mandatory';
      default:
        return null;
    }
  }

  private toCoefficientStatus(situacao: string | null | undefined) {
    switch (situacao) {
      case 'Aprovado':
      case 'aprovado':
      case 'Apr.S.Nota':
      case 'Aproveitamento':
        return 'APR';
      default:
        return situacao ?? '';
    }
  }

  private toCourseRequirements(
    graduation: Graduation | null
  ): CourseRequirements {
    if (graduation === null) {
      return {
        freeCredits: 0,
        limitedCredits: 0,
        mandatoryCredits: 0,
      };
    }

    return {
      freeCredits: graduation.free_credits_number,
      limitedCredits: graduation.limited_credits_number,
      mandatoryCredits: graduation.mandatory_credits_number,
    };
  }
}
