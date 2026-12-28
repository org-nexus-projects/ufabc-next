import { currentQuad } from '@next/utils';

import { EnrollmentNotFound, UserWithoutRA } from '@/errors/custom-errors.js';
import { EnrollmentMapper } from '@/mappers/enrollment-mapper.js';
import { CommentsRepository } from '@/repositories/comments-repository.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import { EnrollmentsRepository } from '@/repositories/enrollments-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class EnrollmentsService extends BaseService {
  private readonly commentsRepository: CommentsRepository;
  private readonly componentsRepository: ComponentsRepository;
  private readonly enrollmentMapper: EnrollmentMapper;
  private readonly enrollmentsRepository: EnrollmentsRepository;

  constructor(context: AppContext) {
    super(context);
    this.commentsRepository = new CommentsRepository(context);
    this.componentsRepository = new ComponentsRepository(context);
    this.enrollmentMapper = new EnrollmentMapper();
    this.enrollmentsRepository = new EnrollmentsRepository(context);
  }

  async listEnrollments(ra?: number | null) {
    const userRa = this.getUserRa(ra);
    const enrollments = await this.enrollmentsRepository.findGradedByRa(userRa);

    return this.enrollmentMapper.toListResponse(enrollments);
  }

  async findEnrollment(ra: number | null | undefined, enrollmentId: string) {
    const userRa = this.getUserRa(ra);
    const enrollment = await this.enrollmentsRepository.findPopulatedByIdAndRa(
      enrollmentId,
      userRa
    );

    if (enrollment === null) {
      throw new EnrollmentNotFound();
    }

    const comments =
      await this.commentsRepository.findByEnrollment(enrollmentId);

    return this.enrollmentMapper.toResponse(enrollment, comments);
  }

  async listComponents(ra: number | null | undefined, season?: string) {
    const userRa = this.getUserRa(ra);
    const actualSeason = season ?? currentQuad();
    const enrollments = await this.enrollmentsRepository.findByRaAndSeason(
      userRa,
      actualSeason
    );

    const ufCodTurmas: Array<string | null | undefined> = [];
    const disciplinaIds: Array<number | null | undefined> = [];
    for (const enrollment of enrollments) {
      ufCodTurmas.push(enrollment.uf_cod_turma);
      disciplinaIds.push(enrollment.disciplina_id);
    }

    const components = await this.componentsRepository.findLeanBySeasonKeys(
      actualSeason,
      ufCodTurmas,
      disciplinaIds
    );

    const data = [];
    for (const enrollment of enrollments) {
      let component;
      for (const candidate of components) {
        if (
          candidate.season === actualSeason &&
          (candidate.uf_cod_turma === enrollment.uf_cod_turma ||
            candidate.disciplina_id === enrollment.disciplina_id)
        ) {
          component = candidate;
          break;
        }
      }

      data.push(
        this.enrollmentMapper.toComponentResponse(
          enrollment,
          component,
          actualSeason
        )
      );
    }

    return data;
  }

  private getUserRa(ra: number | null | undefined) {
    if (ra === null || ra === undefined || ra === 0) {
      throw new UserWithoutRA();
    }

    return ra;
  }
}
