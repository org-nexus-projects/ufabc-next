import type { JobManager } from '@next/queues/manager';

import { JOB_NAMES } from '@/constants.js';
import {
  MoodleCourseMatchDomain,
  type MoodleCourseFacts,
} from '@/domain/moodle-course-match-domain.js';
import { createMoodleMatchError } from '@/errors/moodle-match-errors.js';
import {
  EmailVerificationFailed,
  UserWithoutRA,
} from '@/errors/custom-errors.js';
import type { JobRegistry } from '@/jobs/registry.js';
import { UserModel } from '@/models/User.js';
import { logger as defaultLogger } from '@/utils/logger.js';

import { ArchiveEngine } from './archive-engine.js';
import type { MoodleSession } from './archive-engine.js';

export type MoodleCourseToProcess = MoodleCourseFacts & { viewurl: string };

export type ProcessMoodleCourseInput = {
  course: MoodleCourseToProcess;
  requestingRa?: number;
};

export type ProcessMoodleCourseResult = {
  componentIds: string[];
  flowStarted: boolean;
  message?: string;
  moodleCourseId: number;
  strategy: string;
  success: boolean;
};

export class ComponentsService {
  private readonly logger: ReturnType<typeof defaultLogger.child>;
  private readonly engine: ArchiveEngine;
  private readonly matcher: MoodleCourseMatchDomain;
  private readonly manager?: JobManager<JobRegistry>;
  private readonly globalTraceId?: string;
  private readonly session?: MoodleSession;

  constructor({
    manager,
    globalTraceId,
    session,
  }: {
    manager?: JobManager<JobRegistry>;
    globalTraceId?: string;
    session?: MoodleSession;
  } = {}) {
    this.logger = defaultLogger.child({ globalTraceId });
    this.engine = new ArchiveEngine({ globalTraceId, session });
    this.matcher = new MoodleCourseMatchDomain({ globalTraceId });
    this.manager = manager;
    this.globalTraceId = globalTraceId;
    this.session = session;
  }

  async verifyUserForArchives(session: MoodleSession) {
    const email = await this.engine.getUserEmail(session.sessionId);

    if (email === null) {
      throw new EmailVerificationFailed();
    }

    const user = await UserModel.findOne({ email });

    if (
      user === null ||
      user.ra === undefined ||
      user.ra === null ||
      user.ra === 0
    ) {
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
    options: { globalTraceId?: string; requestingRa?: number } = {}
  ) {
    const data = await this.engine.fetchAndValidateCourses(session);

    await this.manager?.dispatch(JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING, {
      component: data,
      globalTraceId: options.globalTraceId,
      requestingRa: options.requestingRa,
      session,
    });
  }

  async processMoodleCourse(
    input: ProcessMoodleCourseInput
  ): Promise<ProcessMoodleCourseResult> {
    const { course, requestingRa } = input;

    const teacherNames = await this.engine.extractTeacherNames(course.id);
    const outcome = await this.matcher.match(course, {
      requestingRa,
      teacherNames,
    });

    if (outcome.status !== 'matched') {
      throw createMoodleMatchError(outcome, course);
    }

    const componentIds: string[] = [];
    const pendingFiles: Array<{
      componentId: string;
      sourceUrl: string;
      url: string;
    }> = [];

    for (const matchedComponent of outcome.components) {
      componentIds.push(matchedComponent.id);

      const files = await this.engine.extractFiles(
        course.viewurl,
        course.id,
        matchedComponent.id
      );

      for (const file of files) {
        if (file.isFresh || file.url === undefined) {
          continue;
        }
        pendingFiles.push({
          componentId: matchedComponent.id,
          sourceUrl: file.sourceUrl,
          url: file.url,
        });
      }
    }

    if (pendingFiles.length === 0) {
      return {
        componentIds,
        flowStarted: false,
        message: 'All archives are up to date',
        moodleCourseId: course.id,
        strategy: outcome.strategy,
        success: true,
      };
    }

    await this.manager?.dispatchFlow({
      children: pendingFiles.map((file) => ({
        data: {
          component: course.fullname,
          componentId: file.componentId,
          globalTraceId: this.globalTraceId,
          rawUrl: file.url,
          session: this.session,
          sourceUrl: file.sourceUrl,
        },
        name: JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING_PDF,
        queueName: JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING_PDF,
      })),
      data: {
        globalTraceId: this.globalTraceId,
        name: course.fullname,
        total: pendingFiles.length,
      },
      name: `summary-${course.fullname}`,
      queueName: JOB_NAMES.COMPONENTS_ARCHIVES_PROCESSING_SUMMARY,
    });

    return {
      componentIds,
      flowStarted: true,
      moodleCourseId: course.id,
      strategy: outcome.strategy,
      success: true,
    };
  }
}
