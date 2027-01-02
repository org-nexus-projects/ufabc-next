import type {
  HistoryProcessingJobDocument,
  StudentSyncDocument,
} from '@next/db/models';
import { currentQuad, findQuarter } from '@next/utils';
import { z } from 'zod';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { RedisConnector } from '@/connectors/redis.js';
import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import { JOB_NAMES } from '@/constants.js';
import {
  InvalidStudentSession,
  StudentRecordNotFound,
} from '@/errors/custom-errors.js';
import { CoefficientsDomain } from '@/domains/coefficients-domain.js';
import { StudentMapper } from '@/mappers/student-mapper.js';
import type { History } from '@/models/History.js';
import type { StudentCourse } from '@/models/Student.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import { HistoriesRepository } from '@/repositories/histories-repository.js';
import { HistoryProcessingJobsRepository } from '@/repositories/history-processing-jobs-repository.js';
import { StudentSyncRepository } from '@/repositories/student-sync-repository.js';
import { StudentsRepository } from '@/repositories/students-repository.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import type { StudentIdentity } from '@/schemas/auth-sessions.js';
import type {
  ComponentData,
  StudentFailedEventSchema,
  StudentSyncedEventSchema,
} from '@/schemas/ufabc-parser-webhook.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

const SIGAA_SYNC_CACHE_TTL = '24h';

type StudentSyncedData = z.infer<typeof StudentSyncedEventSchema>['data'];
type StudentFailedData = z.infer<typeof StudentFailedEventSchema>['data'];
type HistoryDiscipline = History['disciplinas'][number];

function resolveSyncLogin(
  studentSync: StudentSyncDocument | null,
  data: StudentSyncedData
) {
  const firstEvent = studentSync?.timeline?.[0];
  const metadata = firstEvent?.metadata as { login?: unknown } | undefined;

  if (typeof metadata?.login === 'string' && metadata.login.length > 0) {
    return metadata.login;
  }

  if (typeof data.login === 'string' && data.login.length > 0) {
    return data.login;
  }

  return null;
}

function transformComponentToHistory(
  component: ComponentData
): HistoryDiscipline {
  return {
    ano: Number(component.year),
    categoria: component.category as HistoryDiscipline['categoria'],
    codigo: component.UFCode,
    conceito: component.grade as HistoryDiscipline['conceito'],
    creditos: component.credits,
    disciplina: component.name,
    periodo: component.period,
    situacao: component.status as HistoryDiscipline['situacao'],
    teachers: component.teachers ?? [],
    turma: component.class ?? '',
  };
}

export class StudentsService extends BaseService {
  private readonly componentsRepository: ComponentsRepository;
  private readonly context: AppContext;
  private readonly historiesRepository: HistoriesRepository;
  private readonly historyProcessingJobsRepository: HistoryProcessingJobsRepository;
  private readonly parserConnector: UfabcParserConnector;
  private readonly redisConnector: RedisConnector;
  private readonly studentMapper: StudentMapper;
  private readonly studentSyncRepository: StudentSyncRepository;
  private readonly studentsRepository: StudentsRepository;
  private readonly usersRepository: UsersRepository;

  constructor(context: AppContext) {
    super(context);
    this.componentsRepository = new ComponentsRepository(context);
    this.context = context;
    this.historiesRepository = new HistoriesRepository(context);
    this.historyProcessingJobsRepository = new HistoryProcessingJobsRepository(
      context
    );
    this.parserConnector = new UfabcParserConnector(context);
    this.redisConnector = new RedisConnector(context);
    this.studentMapper = new StudentMapper();
    this.studentSyncRepository = new StudentSyncRepository(context);
    this.studentsRepository = new StudentsRepository(context);
    this.usersRepository = new UsersRepository(context);
  }

  async getStudent(identity: StudentIdentity) {
    const season = currentQuad();
    const student = await this.studentsRepository.findLeanByLoginAndSeason(
      identity.login,
      season
    );

    if (student === null) {
      throw new StudentRecordNotFound();
    }

    return this.studentMapper.toMatriculaResponse(student);
  }

  async listComponentRequests(identity: StudentIdentity, season: string) {
    const ra = await this.resolveRa(identity);

    if (ra === null) {
      throw new StudentRecordNotFound();
    }

    const student = await this.studentsRepository.findByRaAndSeason(ra, season);

    if (student === null) {
      throw new StudentRecordNotFound();
    }

    return await this.componentsRepository.findRequestsBySeason(
      season,
      student.aluno_id ?? null
    );
  }

  async updateStudent({
    graduationId,
    identity,
    studentId,
  }: {
    graduationId: number;
    identity: StudentIdentity;
    studentId: number;
  }) {
    const season = currentQuad();
    const ra = await this.resolveRa(identity);

    if (ra === null) {
      throw new StudentRecordNotFound();
    }

    const student = await this.studentsRepository.findByRaAndSeason(ra, season);

    if (student === null) {
      throw new StudentRecordNotFound();
    }

    const history = await this.historiesRepository.findLatestDisciplinasByRa(
      student.ra
    );

    if (history === null) {
      throw new StudentRecordNotFound();
    }

    await this.studentsRepository.updateMatriculaByRaAndSeason(
      student.ra,
      season,
      studentId,
      graduationId
    );

    return this.studentMapper.toUpdateResponse(studentId, history.disciplinas);
  }

  async syncSigaaStudent({
    identity,
    sessionId,
    viewId,
  }: {
    identity: StudentIdentity;
    sessionId: string;
    viewId: string;
  }) {
    if (identity.ra === null) {
      throw new InvalidStudentSession();
    }

    const ra = Number(identity.ra);
    const cacheKey = `students:sigaa:synced:${ra}`;
    const cached = await this.redisConnector.getJSON<string>(cacheKey);

    if (cached !== null) {
      this.logger.debug({ cacheKey }, 'Student already synced');
      return { status: 'cached' };
    }

    const studentSync = await this.studentSyncRepository.findOrCreate(
      ra,
      identity.login
    );

    await this.parserConnector.syncStudent({
      sessionId,
      viewId,
    });
    await this.studentSyncRepository.markAwaiting(studentSync, identity.login);
    await this.redisConnector.setJSON(
      cacheKey,
      identity.login,
      SIGAA_SYNC_CACHE_TTL
    );

    return { status: 'success' };
  }

  async processStudentSyncEvent({
    data,
    deliveryId,
    event,
  }: {
    data: StudentFailedData | StudentSyncedData;
    deliveryId: string;
    event: 'student.failed' | 'student.synced';
  }) {
    const idempotencyKey = `${data.ra}-${deliveryId}`;
    let processingJob =
      await this.historyProcessingJobsRepository.findByIdempotencyKey(
        idempotencyKey
      );

    if (processingJob === null) {
      processingJob =
        await this.historyProcessingJobsRepository.createForWebhook({
          idempotencyKey,
          payload: data,
          ra: data.ra,
        });
      this.logger.info(
        { deliveryId, jobId: processingJob._id.toString() },
        'Created history processing job'
      );
    }

    if (event === 'student.synced') {
      return await this.handleStudentSynced(
        processingJob,
        deliveryId,
        data as StudentSyncedData
      );
    }

    if (event === 'student.failed') {
      return await this.handleStudentFailed(
        processingJob,
        deliveryId,
        data as StudentFailedData
      );
    }

    return {
      event,
      message: 'Unknown event type',
      success: false,
    };
  }

  private async handleStudentSynced(
    processingJob: HistoryProcessingJobDocument,
    deliveryId: string,
    data: StudentSyncedData
  ) {
    this.logger.info(
      {
        componentsCount: data.components.length,
        deliveryId,
      },
      'Student sync completed successfully'
    );

    const season = currentQuad();
    await this.historyProcessingJobsRepository.transition(
      processingJob,
      'processing',
      { note: 'Processing student data', source: 'webhook' }
    );

    const studentSync = await this.studentSyncRepository.findByRa(data.ra);
    if (studentSync) {
      await this.studentSyncRepository.transition(studentSync, 'processing', {
        note: 'Processing student data from webhook',
        source: 'webhook',
      });
    }

    const login = resolveSyncLogin(studentSync, data);
    if (login === null) {
      this.logger.warn(
        { deliveryId, ra: data.ra },
        'No login found in StudentSync timeline, skipping student record upsert'
      );
      await this.historyProcessingJobsRepository.markFailed(
        processingJob,
        {
          code: 'MISSING_LOGIN',
          details: null,
          message: 'No login found in StudentSync timeline',
        },
        { source: 'webhook' }
      );

      return {
        deliveryId,
        event: 'student.synced',
        message: 'No login found for student',
        success: false,
      };
    }

    await this.upsertStudentRecord(data, season, login);
    await this.createHistoryRecord(data);

    await this.historyProcessingJobsRepository.transition(
      processingJob,
      'completed',
      { note: 'Student history processed successfully' }
    );

    if (studentSync) {
      await this.studentSyncRepository.transition(studentSync, 'completed', {
        note: 'Student data processed successfully',
        source: 'webhook',
      });
    }

    const coefficientsBySeason = new CoefficientsDomain().calculateBySeason(
      data.components,
      data.graduations
    );

    const queueConnector = new QueueConnector(this.context);
    await queueConnector.dispatch(JOB_NAMES.PROCESS_COMPONENTS_ENROLLMENTS, {
      coefficientsBySeason,
      component: data.components,
      historyJobId: processingJob._id.toString(),
      ra: Number(data.ra),
    });

    this.logger.info(
      {
        deliveryId,
        jobId: processingJob._id.toString(),
      },
      'Student history processed and saved'
    );

    return {
      deliveryId,
      event: 'student.synced',
      jobId: processingJob._id.toString(),
      processedAt: new Date().toISOString(),
      success: true,
    };
  }

  private async handleStudentFailed(
    processingJob: HistoryProcessingJobDocument,
    deliveryId: string,
    data: StudentFailedData
  ) {
    this.logger.error(
      {
        deliveryId,
        errorCode: data.error.code,
        errorDescription: data.error.description,
      },
      'Student sync failed'
    );

    await this.historyProcessingJobsRepository.markFailed(
      processingJob,
      {
        code: data.error.code,
        details: data.error.additionalData ?? null,
        message: data.error.description,
      },
      { source: 'webhook' }
    );

    const studentSync = await this.studentSyncRepository.findByRa(data.ra);
    if (studentSync) {
      await this.studentSyncRepository.markFailed(
        studentSync,
        data.error.description,
        {
          errorCode: data.error.code,
          errorDetails: data.error.additionalData,
          source: 'webhook',
        }
      );
    }

    return {
      deliveryId,
      event: 'student.failed',
      jobId: processingJob._id.toString(),
      processedAt: new Date().toISOString(),
      success: true,
    };
  }

  private async upsertStudentRecord(
    data: StudentSyncedData,
    season: string,
    login: string
  ) {
    const { coefficients, ra, student } = data;
    const courseData: StudentCourse = {
      ca: coefficients.ca,
      cp: coefficients.cp,
      cr: coefficients.cr,
      ind_afinidade: coefficients.ik,
      nome_curso: student.course,
      turno: student.shift as StudentCourse['turno'],
    };

    await this.studentsRepository.saveCourseFromParser({
      course: courseData,
      login,
      ra: Number(ra),
      season,
    });
  }

  private async createHistoryRecord(data: StudentSyncedData) {
    const { coefficients, components, ra, student } = data;
    const { year: currentYear, quad: currentQuadValue } = findQuarter();
    const disciplinas: HistoryDiscipline[] = [];

    for (const component of components) {
      disciplinas.push(transformComponentToHistory(component));
    }

    const historyUpdate = {
      coefficient: {
        accumulated_credits: 0,
        ca_acumulado: coefficients.ca ?? 0,
        ca_quad: coefficients.ca ?? 0,
        cp_acumulado: coefficients.cp ?? 0,
        cr_acumulado: coefficients.cr ?? 0,
        cr_quad: coefficients.cr ?? 0,
        percentage_approved: 0,
        period_credits: 0,
      },
      coefficientQuad: currentQuadValue,
      coefficientYear: currentYear,
      curso: student.course.toLowerCase(),
      disciplinas,
      grade: student.campus,
      ra: Number(ra),
    };

    await Promise.all([
      this.historiesRepository.saveHistoryFromParser(historyUpdate),
      this.historiesRepository.saveGraduationHistoryFromParser({
        ...historyUpdate,
        entryPeriod: student.startedAt,
        shift: student.shift,
      }),
    ]);
  }

  private async resolveRa(identity: StudentIdentity) {
    if (identity.ra !== null) {
      const numericRa = Number(identity.ra);

      if (Number.isFinite(numericRa) && numericRa > 0) {
        return numericRa;
      }
    }

    return await this.usersRepository.findRaByLogin(identity.login);
  }
}
