import type { JobManager } from '@next/queues/manager';

import { JOB_NAMES } from '@/constants.js';
import {
  EmailVerificationFailed,
  UserWithoutRA,
} from '@/errors/custom-errors.js';
import type { JobRegistry } from '@/jobs/registry.js';
import { ComponentArchiveMapper } from '@/mappers/component-archive-mapper.js';
import { UserModel } from '@/models/User.js';
import { ComponentArchivesRepository } from '@/repositories/component-archives-repository.js';
import { logger as defaultLogger } from '@/utils/logger.js';
import { getUserRas } from '@/utils/user-ras.js';

import { ArchiveEngine } from './archive-engine.js';
import type { MoodleSession } from './archive-engine.js';

export class ComponentsService {
  private readonly archiveMapper = new ComponentArchiveMapper();
  private readonly archivesRepository: ComponentArchivesRepository;
  private readonly logger: ReturnType<typeof defaultLogger.child>;
  private readonly engine: ArchiveEngine;
  private readonly manager?: JobManager<JobRegistry>;

  constructor({
    manager,
    globalTraceId,
  }: {
    requestId?: string;
    manager?: JobManager<JobRegistry>;
    globalTraceId?: string;
  }) {
    this.logger = defaultLogger.child({ globalTraceId });
    this.engine = new ArchiveEngine({ globalTraceId });
    this.archivesRepository = new ComponentArchivesRepository({
      globalTraceId,
    });
    this.manager = manager;
  }

  async verifyUserForArchives(session: MoodleSession) {
    const email = await this.engine.getUserEmail(session.sessionId);

    if (email === null) {
      throw new EmailVerificationFailed();
    }

    const user = await UserModel.findOne({ email });

    const userRas = user ? await getUserRas(String(user._id), user.ra) : [];

    if (userRas.length === 0) {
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
    globalTraceId?: string,
    enrolledCodigos?: string[]
  ) {
    const data = await this.engine.fetchAndValidateCourses(session);

    await this.manager?.dispatch(JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING, {
      component: data,
      enrolledCodigos,
      globalTraceId,
      session,
    });
  }

  async listComponentArchives(componentId: string) {
    const archives =
      await this.archivesRepository.findByComponentId(componentId);

    return archives.map((archive) => this.archiveMapper.toResponse(archive));
  }
}
