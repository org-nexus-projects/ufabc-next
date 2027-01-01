import { currentQuad } from '@next/utils';

import { RedisConnector } from '@/connectors/redis.js';
import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import { HistoriesRepository } from '@/repositories/histories-repository.js';
import { StudentSyncRepository } from '@/repositories/student-sync-repository.js';
import { StudentsRepository } from '@/repositories/students-repository.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import { StudentMapper } from '@/mappers/student-mapper.js';
import {
  InvalidStudentSession,
  StudentRecordNotFound,
} from '@/errors/custom-errors.js';
import type { StudentIdentity } from '@/schemas/v2/auth-sessions.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

const SIGAA_SYNC_CACHE_TTL = '24h';

export class StudentsService extends BaseService {
  private readonly componentsRepository: ComponentsRepository;
  private readonly historiesRepository: HistoriesRepository;
  private readonly parserConnector: UfabcParserConnector;
  private readonly redisConnector: RedisConnector;
  private readonly studentMapper: StudentMapper;
  private readonly studentSyncRepository: StudentSyncRepository;
  private readonly studentsRepository: StudentsRepository;
  private readonly usersRepository: UsersRepository;

  constructor(context: AppContext) {
    super(context);
    this.componentsRepository = new ComponentsRepository(context);
    this.historiesRepository = new HistoriesRepository(context);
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
