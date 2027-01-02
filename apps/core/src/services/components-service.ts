import { orderBy } from 'lodash-es';

import { RedisConnector } from '@/connectors/redis.js';
import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import {
  COMPONENT_OFFERS_CACHE_TTL,
  INTERDISCIPLINARY_COURSE_NAMES,
  LEGACY_KICK_ORDER_SEASONS,
} from '@/constants.js';
import {
  ComponentNotFound,
  Forbidden,
} from '@/errors/custom-errors.js';
import {
  ComponentMapper,
  type KickStudent,
} from '@/mappers/component-mapper.js';
import { CommentsRepository } from '@/repositories/comments-repository.js';
import {
  type ComponentCountField,
  type ComponentStatisticsOptions,
  ComponentsRepository,
} from '@/repositories/components-repository.js';
import { EnrollmentsRepository } from '@/repositories/enrollments-repository.js';
import { SubjectsRepository } from '@/repositories/subjects-repository.js';
import {
  StudentsRepository,
  type StudentCourseGroup,
  type StudentCourseRow,
} from '@/repositories/students-repository.js';
import { TeachersRepository } from '@/repositories/teachers-repository.js';
import { UsersRepository } from '@/repositories/users-repository.js';
import type {
  ComponentOffer,
  ComponentStatisticsListQuery,
  KickCriterion,
} from '@/schemas/components.js';
import type { ComponentEnrollments } from '@/schemas/ufabc-parser-webhook.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class ComponentsService extends BaseService {
  private readonly commentsRepository: CommentsRepository;
  private readonly componentMapper: ComponentMapper;
  private readonly componentsRepository: ComponentsRepository;
  private readonly enrollmentsRepository: EnrollmentsRepository;
  private readonly parserConnector: UfabcParserConnector;
  private readonly redisConnector: RedisConnector;
  private readonly studentsRepository: StudentsRepository;
  private readonly subjectsRepository: SubjectsRepository;
  private readonly teachersRepository: TeachersRepository;
  private readonly usersRepository: UsersRepository;

  constructor(context: AppContext) {
    super(context);
    this.commentsRepository = new CommentsRepository(context);
    this.componentMapper = new ComponentMapper();
    this.componentsRepository = new ComponentsRepository(context);
    this.enrollmentsRepository = new EnrollmentsRepository(context);
    this.parserConnector = new UfabcParserConnector(context);
    this.redisConnector = new RedisConnector(context);
    this.studentsRepository = new StudentsRepository(context);
    this.subjectsRepository = new SubjectsRepository(context);
    this.teachersRepository = new TeachersRepository(context);
    this.usersRepository = new UsersRepository(context);
  }

  async listComponents(season: string) {
    const components =
      await this.componentsRepository.findPopulatedBySeason(season);

    return this.componentMapper.toListResponse(components);
  }

  async listComponentOffers(season: string) {
    const cacheKey = `list:component-offers:${season}`;
    const cachedOffers =
      await this.redisConnector.getJSON<ComponentOffer[]>(cacheKey);

    if (cachedOffers !== null) {
      return cachedOffers;
    }

    const components = await this.parserConnector.getComponentsBySeason(season);
    const offers = this.componentMapper.toOfferListResponse(components);

    await this.redisConnector.setJSON(
      cacheKey,
      offers,
      COMPONENT_OFFERS_CACHE_TTL
    );

    return offers;
  }

  async listStudentComponents(season: string) {
    const components =
      await this.componentsRepository.findPopulatedBySeason(season);

    return this.componentMapper.toStudentListResponse(components);
  }

  async getUsageStatistics(season: string) {
    const options = await this.resolveStatisticsOptions({ season });
    const metrics = await this.componentsRepository.findUsageStatistics(
      season,
      options.countField
    );
    const [users, currentAlunos, comments, enrollments] = await Promise.all([
      this.usersRepository.countWithRa(),
      this.studentsRepository.countBySeason(season),
      this.commentsRepository.countAll(),
      this.enrollmentsRepository.countGraded(),
    ]);

    return {
      comments,
      currentAlunos,
      enrollments,
      subjects: metrics.subjects,
      teachers: metrics.teachers,
      totalAlunos: metrics.totalAlunos,
      users,
    };
  }

  async getStatisticsOverview(season: string) {
    const options = await this.resolveStatisticsOptions({ season });
    return await this.componentsRepository.findStatisticsOverview(
      season,
      options
    );
  }

  async listClassStatistics(query: ComponentStatisticsListQuery) {
    const options = await this.resolveStatisticsOptions(query);
    return await this.componentsRepository.findClassStatisticsPage(
      query,
      options
    );
  }

  async listSubjectStatistics(query: ComponentStatisticsListQuery) {
    const options = await this.resolveStatisticsOptions(query);
    return await this.componentsRepository.findSubjectStatisticsPage(
      query,
      options
    );
  }

  async listCourseStatistics(query: ComponentStatisticsListQuery) {
    const options = await this.resolveStatisticsOptions(query);
    return await this.componentsRepository.findCourseStatisticsPage(
      query,
      options
    );
  }

  private async resolveStatisticsOptions({
    courseId,
    season,
  }: {
    courseId?: number;
    season: string;
  }): Promise<ComponentStatisticsOptions> {
    const hasKickedComponents =
      await this.componentsRepository.hasKickedComponents(season);
    const countField: ComponentCountField = hasKickedComponents
      ? 'before_kick'
      : 'alunos_matriculados';

    const excludedCourseIds: number[] = [];
    if (courseId !== undefined) {
      const interdisciplinaryCourseIds =
        await this.studentsRepository.findCourseIdsByNames(
          INTERDISCIPLINARY_COURSE_NAMES
        );

      if (!interdisciplinaryCourseIds.includes(courseId)) {
        for (const id of interdisciplinaryCourseIds) {
          excludedCourseIds.push(id);
        }
      }
    }

    return { countField, excludedCourseIds };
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

  async updateGroupUrl({
    groupURL,
    originKey,
    season,
  }: {
    groupURL: string | null;
    originKey: string;
    season: string;
  }) {
    const result = await this.componentsRepository.updateGroupUrl(
      originKey,
      season,
      groupURL
    );

    if (result.matchedCount === 0) {
      throw new ComponentNotFound(originKey);
    }

    return {
      groupURL,
      message: 'GroupURL updated successfully',
      originKey,
      season,
    };
  }

  async listGroupUrls(season: string) {
    const components =
      await this.componentsRepository.findGroupUrlsBySeason(season);

    return this.componentMapper.toGroupUrlListResponse(components);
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

  async syncFromParser(componentKey: string) {
    const [component] =
      await this.parserConnector.getComponentByKey(componentKey);

    if (!component) {
      throw new ComponentNotFound(componentKey);
    }

    const [subjectCode] = component.ufComponentCode.split('-');
    const subject = await this.subjectsRepository.findOrCreateByNameAndCode(
      component.name,
      component.credits,
      subjectCode
    );

    const main = component.teachers.find(
      (teacher) => teacher.role === 'professor'
    );
    const practice = component.teachers.find(
      (teacher) => teacher.role === 'practice'
    );

    const teoriaTeacherId = await this.teachersRepository.findOrCreateByName(
      main?.name ?? null
    );
    const praticaTeacherId = await this.teachersRepository.findOrCreateByName(
      practice?.name ?? null
    );

    const existingComponent =
      await this.componentsRepository.findBySeasonAndClassroomCode(
        component.season,
        component.ufClassroomCode
      );

    const tpi = [
      component.tpi.theory,
      component.tpi.practice,
      component.tpi.individual,
    ];
    const turno = component.shift === 'morning' ? 'diurno' : 'noturno';

    if (existingComponent) {
      await this.componentsRepository.updateById(existingComponent._id, {
        campus: component.campus,
        disciplina: subject.name,
        kind: 'api',
        origin_key: component.componentKey,
        pratica: praticaTeacherId ?? undefined,
        subject: subject._id,
        teoria: teoriaTeacherId ?? undefined,
        tpi,
        turma: component.componentClass,
        turno,
        vagas: component.vacancies,
      });

      return {
        componentId: existingComponent._id,
        message: 'Component updated successfully',
      };
    }

    const [year, quad] = component.season.split(':').map(Number);
    const obrigatorias: number[] = [];
    for (const course of component.courses ?? []) {
      if (course.category === 'mandatory') {
        obrigatorias.push(course.UFCourseId);
      }
    }

    const newComponent = await this.componentsRepository.create({
      after_kick: [],
      alunos_matriculados: [],
      before_kick: [],
      campus: component.campus,
      codigo: component.ufComponentCode,
      disciplina: subject.name ?? component.name,
      disciplina_id:
        component.alternateUfabcComponentId ?? component.ufComponentId,
      ideal_quad: false,
      kind: 'api',
      obrigatorias,
      origin_key: component.componentKey,
      pratica: praticaTeacherId ?? undefined,
      quad,
      season: component.season,
      subject: subject._id,
      teoria: teoriaTeacherId ?? undefined,
      tpi,
      turma: component.componentClass,
      turno,
      uf_cod_turma: component.ufClassroomCode,
      vagas: component.vacancies,
      year,
    });

    return { component: newComponent, created: true };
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
      await this.studentsRepository.existsByStudentIdAndSeason(
        studentId,
        season
      );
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

    const criteria =
      sort !== undefined
        ? [sort]
        : this.getDefaultKickCriteria(component.ideal_quad, season);
    const directions = this.getKickDirections(criteria, component.turno);

    const studentIds = this.getKickStudentIds(component);
    const courseRows =
      await this.studentsRepository.findCourseRowsBySeasonAndAlunoIds(
        season,
        studentIds
      );
    const courseGroups =
      await this.studentsRepository.findCourseGroupsBySeason(season);

    const reservedCourseIds = this.getReservedCourseIds(
      component.obrigatorias ?? [],
      courseGroups
    );
    const students = this.buildKickStudents(courseRows, reservedCourseIds);
    const uniqueStudents = this.sortAndDeduplicateKicks(
      students,
      criteria,
      directions
    );

    return this.componentMapper.toKickListResponse(uniqueStudents);
  }

  private getDefaultKickCriteria(
    idealQuad: boolean,
    season: string
  ): KickCriterion[] {
    const baseCriteria: KickCriterion[] = ['reserva', 'turno', 'ik'];

    if (LEGACY_KICK_ORDER_SEASONS.includes(season)) {
      return [...baseCriteria, 'cp', 'cr'];
    }

    if (idealQuad) {
      return [...baseCriteria, 'cr', 'cp'];
    }

    return [...baseCriteria, 'cp', 'cr'];
  }

  private getKickDirections(criteria: KickCriterion[], componentShift: string) {
    const directions: Array<'asc' | 'desc'> = [];

    for (const criterion of criteria) {
      const direction =
        criterion === 'turno' && componentShift === 'diurno' ? 'asc' : 'desc';
      directions.push(direction);
    }

    return directions;
  }

  private getKickStudentIds(component: {
    after_kick?: number[] | null;
    alunos_matriculados?: number[] | null;
    before_kick?: number[] | null;
  }) {
    const afterKick = component.after_kick ?? [];

    if (afterKick.length === 0) {
      return component.alunos_matriculados ?? [];
    }

    return component.before_kick ?? [];
  }

  private getReservedCourseIds(
    mandatoryCourseIds: number[],
    courseGroups: StudentCourseGroup[]
  ) {
    const interdisciplinaryCourseIds = new Set<number>();

    for (const group of courseGroups) {
      if (!INTERDISCIPLINARY_COURSE_NAMES.includes(group._id)) {
        continue;
      }

      for (const id of group.ids) {
        if (id !== null && id !== undefined && id !== '') {
          interdisciplinaryCourseIds.add(Number(id));
        }
      }
    }

    const reservedCourseIds: number[] = [];

    for (const courseId of mandatoryCourseIds) {
      if (!interdisciplinaryCourseIds.has(courseId)) {
        reservedCourseIds.push(courseId);
      }
    }

    return reservedCourseIds;
  }

  private buildKickStudents(
    courseRows: StudentCourseRow[],
    reservedCourseIds: number[]
  ) {
    const reservedCourseIdSet = new Set(reservedCourseIds);
    const students: KickStudent[] = [];

    for (const row of courseRows) {
      if (row.aluno_id === null || row.aluno_id === undefined) {
        continue;
      }

      const courseId = row.cursos.id_curso;
      const isReserved =
        courseId !== null &&
        courseId !== undefined &&
        reservedCourseIdSet.has(courseId);

      students.push({
        cp: row.cursos.cp ?? null,
        cr: row.cursos.cr ?? null,
        courseName: row.cursos.nome_curso,
        ik: isReserved ? (row.cursos.ind_afinidade ?? 0) : 0,
        isReserved,
        shift: row.cursos.turno,
        studentId: row.aluno_id,
      });
    }

    return students;
  }

  private sortAndDeduplicateKicks(
    students: KickStudent[],
    criteria: KickCriterion[],
    directions: Array<'asc' | 'desc'>
  ) {
    const sortedStudents = orderBy(students, criteria, directions);
    const seenStudentIds = new Set<number>();
    const uniqueStudents: KickStudent[] = [];

    for (const student of sortedStudents) {
      if (seenStudentIds.has(student.studentId)) {
        continue;
      }

      seenStudentIds.add(student.studentId);
      uniqueStudents.push(student);
    }

    return uniqueStudents;
  }
}
