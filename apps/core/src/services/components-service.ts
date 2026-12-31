import { orderBy as LodashOrderBy } from 'lodash-es';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES } from '@/constants.js';
import {
  ComponentNotFound,
  EmailVerificationFailed,
  Forbidden,
  UserWithoutRA,
} from '@/errors/custom-errors.js';
import {
  ComponentMapper,
  type KickStudent,
} from '@/mappers/component-mapper.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import { StudentsRepository } from '@/repositories/students-repository.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import type { KickCriterion } from '@/schemas/v2/components.js';
import type { ComponentEnrollments } from '@/schemas/v2/webhook/ufabc-parser.js';
import type { AppContext } from '@/utils/context.js';

import { ArchiveEngine } from './archive-engine.js';
import type { MoodleSession } from './archive-engine.js';
import { BaseService } from './base-service.js';

const OLD_KICK_RULE_SEASONS = [
  '2020:2',
  '2020:3',
  '2021:1',
  '2021:2',
  '2021:3',
  '2022:1',
  '2022:2',
  '2022:3',
  '2023:1',
  '2023:2',
  '2023:3',
  '2024:1',
  '2024:2',
  '2024:3',
  '2025:1',
];

const INTER_COURSES = [
  'Bacharelado em Ciência e Tecnologia',
  'Bacharelado em Ciências e Humanidades',
];

export class ComponentsService extends BaseService {
  private readonly componentMapper: ComponentMapper;
  private readonly componentsRepository: ComponentsRepository;
  private readonly engine: ArchiveEngine;
  private readonly queueConnector: QueueConnector;
  private readonly studentsRepository: StudentsRepository;
  private readonly usersRepository: UsersRepository;

  constructor(context: AppContext) {
    super(context);
    this.componentMapper = new ComponentMapper();
    this.componentsRepository = new ComponentsRepository(context);
    this.engine = new ArchiveEngine(context);
    this.queueConnector = new QueueConnector(context);
    this.studentsRepository = new StudentsRepository(context);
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

  async listStudentComponents(season: string) {
    const components =
      await this.componentsRepository.findPopulatedBySeason(season);

    return this.componentMapper.toStudentListResponse(components);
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

  async listComponentKicks({
    componentId,
    season,
    sort,
    studentId,
  }: {
    componentId: number;
    season: string;
    sort?: KickCriterion;
    studentId?: number;
  }) {
    if (studentId === undefined) {
      throw new Forbidden();
    }

    const studentExists =
      await this.studentsRepository.existsByAlunoIdAndSeason(studentId, season);
    if (!studentExists) {
      throw new Forbidden();
    }

    const component =
      await this.componentsRepository.findLeanByDisciplinaIdAndSeason(
        componentId,
        season
      );
    if (component === null) {
      throw new ComponentNotFound(String(componentId));
    }

    let kicks: KickCriterion[] = [];
    if (sort) {
      kicks = [sort];
    } else {
      kicks = this.getKickRule(component.ideal_quad, season);
    }

    const kicksOrder: Array<'asc' | 'desc'> = [];
    for (const kick of kicks) {
      if (kick === 'turno') {
        kicksOrder.push(component.turno === 'diurno' ? 'asc' : 'desc');
        continue;
      }
      kicksOrder.push('desc');
    }

    const studentIds = this.resolveStudentIds(component);
    const courseRows =
      await this.studentsRepository.findCourseRowsBySeasonAndAlunoIds(
        season,
        studentIds
      );
    const courseGroups =
      await this.studentsRepository.findCourseGroupsBySeason(season);

    const interCourseIds = this.getInterCourseIds(courseGroups);
    const obrigatorias = this.getObrigatoriasFromComponents(
      component.obrigatorias ?? [],
      interCourseIds
    );

    const students: KickStudent[] = [];
    for (const row of courseRows) {
      if (row.aluno_id === null || row.aluno_id === undefined) {
        continue;
      }

      const reserva =
        row.cursos.id_curso !== null &&
        row.cursos.id_curso !== undefined &&
        obrigatorias.includes(row.cursos.id_curso);

      students.push({
        cp: row.cursos.cp ?? null,
        cr: row.cursos.cr ?? null,
        curso: row.cursos.nome_curso,
        ik: reserva ? (row.cursos.ind_afinidade ?? 0) : 0,
        reserva,
        studentId: row.aluno_id,
        turno: row.cursos.turno,
      });
    }

    const sortedStudents = LodashOrderBy(students, kicks, kicksOrder);
    const uniqueStudents: KickStudent[] = [];
    const seenStudentIds = new Set<number>();
    for (const student of sortedStudents) {
      if (seenStudentIds.has(student.studentId)) {
        continue;
      }
      seenStudentIds.add(student.studentId);
      uniqueStudents.push(student);
    }

    return this.componentMapper.toKickListResponse(uniqueStudents);
  }

  private getKickRule(idealQuad: boolean, season: string): KickCriterion[] {
    let coefficientRule: KickCriterion[] = [];
    if (OLD_KICK_RULE_SEASONS.includes(season)) {
      coefficientRule = ['cp', 'cr'];
    } else if (idealQuad) {
      coefficientRule = ['cr', 'cp'];
    } else {
      coefficientRule = ['cp', 'cr'];
    }

    return ['reserva', 'turno', 'ik', ...coefficientRule];
  }

  private resolveStudentIds(component: {
    after_kick?: number[] | null;
    alunos_matriculados?: number[] | null;
    before_kick?: number[] | null;
  }) {
    const afterKick = component.after_kick ?? [];
    const beforeKick = component.before_kick ?? [];
    const isAfterKick = afterKick.length > 0;

    if (!isAfterKick) {
      return component.alunos_matriculados ?? [];
    }

    return beforeKick;
  }

  private getInterCourseIds(
    courseGroups: Array<{
      _id: string;
      ids: Array<number | string | null>;
    }>
  ) {
    const ids: number[] = [];
    for (const group of courseGroups) {
      if (!INTER_COURSES.includes(group._id)) {
        continue;
      }

      for (const id of group.ids) {
        if (id !== null && id !== undefined && id !== '') {
          ids.push(Number(id));
        }
      }
    }

    return ids;
  }

  private getObrigatoriasFromComponents(
    obrigatorias: number[],
    filterList: number[]
  ) {
    const removeSet = new Set(filterList);
    const filtered: number[] = [];
    for (const obrigatoria of obrigatorias) {
      if (!removeSet.has(obrigatoria)) {
        filtered.push(obrigatoria);
      }
    }
    return filtered;
  }
}
