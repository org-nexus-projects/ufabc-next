import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES } from '@/constants.js';
import {
  ComponentNotFound,
  EmailVerificationFailed,
  UserWithoutRA,
} from '@/errors/custom-errors.js';
import { ComponentMapper } from '@/mappers/component-mapper.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import type { ComponentEnrollments } from '@/schemas/v2/webhook/ufabc-parser.js';
import type { AppContext } from '@/utils/context.js';

import { ArchiveEngine } from './archive-engine.js';
import type { MoodleSession } from './archive-engine.js';
import { BaseService } from './base-service.js';

export class ComponentsService extends BaseService {
  private readonly componentMapper: ComponentMapper;
  private readonly componentsRepository: ComponentsRepository;
  private readonly engine: ArchiveEngine;
  private readonly queueConnector: QueueConnector;
  private readonly usersRepository: UsersRepository;

  constructor(context: AppContext) {
    super(context);
    this.componentMapper = new ComponentMapper();
    this.componentsRepository = new ComponentsRepository(context);
    this.engine = new ArchiveEngine(context);
    this.queueConnector = new QueueConnector(context);
    this.usersRepository = new UsersRepository(context);
  }

  async verifyUserForArchives(session: MoodleSession) {
    const email = await this.engine.getUserEmail(session.sessionId);

    if (email === null) {
      throw new EmailVerificationFailed();
    }

    const user = await this.usersRepository.findByEmail(email);

    if (user?.ra === undefined || user.ra === null || user.ra === 0) {
      this.logger.warn(
        { email },
        'User does not have RA, skipping enrollment check'
      );
      throw new UserWithoutRA();
    }

    return user;
  }

  async processComponentArchives(
    session: MoodleSession,
    enrolledCodigos?: string[]
  ) {
    const data = await this.engine.fetchAndValidateCourses(session);

    await this.queueConnector.dispatch(
      JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING,
      {
        component: data,
        enrolledCodigos,
        session,
      }
    );
  }

  async listComponents(season: string) {
    const components =
      await this.componentsRepository.findPopulatedBySeason(season);

    return this.componentMapper.toListResponse(components);
  }

  async listPendingGroupUrl(season: string, originKey?: string) {
    if (originKey !== undefined) {
      const component =
        await this.componentsRepository.findLeanByOriginKeyAndSeason(
          originKey,
          season
        );

      if (component === null) {
        throw new ComponentNotFound(originKey);
      }

      return this.componentMapper.toPendingGroupUrlResponse(component);
    }

    const components =
      await this.componentsRepository.aggregatePendingGroupUrl(season);

    return this.componentMapper.toPendingGroupUrlListResponse(components);
  }

  async updateEnrolledStudents({
    componentKey,
    season,
    studentIds,
  }: ComponentEnrollments) {
    const updated = await this.componentsRepository.updateEnrolledStudents(
      componentKey,
      season,
      studentIds
    );

    if (!updated) {
      throw new ComponentNotFound(componentKey);
    }
  }
}
