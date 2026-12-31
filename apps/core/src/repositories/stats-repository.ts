import type { PipelineStage, QueryFilter as FilterQuery } from 'mongoose';

import {
  GRADED_CONCEPTS,
  INTERDISCIPLINARY_COURSE_NAMES,
} from '@/constants.js';
import { CommentModel } from '@/models/Comment.js';
import { type Component, ComponentModel } from '@/models/Component.js';
import { EnrollmentModel } from '@/models/Enrollment.js';
import { StudentModel } from '@/models/Student.js';
import { UserModel } from '@/models/User.js';
import type { StatsListQuery } from '@/schemas/v2/stats.js';

import { BaseRepository } from './base-repository.js';

export type StatsClassRow = {
  deficit: number;
  disciplina: string;
  ratio: number;
  requisicoes: number;
  turma: string;
  turno: 'diurno' | 'noturno';
  vagas: number;
};

export type StatsSubjectRow = {
  deficit: number;
  disciplina: string;
  ratio: number;
  requisicoes: number;
  vagas: number;
};

export type StatsCourseRow = {
  _id: number;
  deficit: number;
  ratio: number;
  requisicoes: number;
  vagas: number;
};

export type StatsUsageData = {
  comments: number;
  currentAlunos: number;
  enrollments: number;
  subjects: number;
  teachers: number;
  totalAlunos: number;
  users: number;
};

export type StatsOverviewData = {
  deficit: number;
};

export type StatsListResult<T> = {
  data: T[];
  total: number;
};

type ComponentStats = {
  subjects: number;
  teachers: number;
  totalAlunos: number;
};

type BaseQuery = Pick<StatsListQuery, 'courseId' | 'season' | 'turno'>;

export class StatsRepository extends BaseRepository {
  async findUsage(season: string): Promise<StatsUsageData> {
    this.logger.debug({ season }, 'Finding platform usage stats');

    const isPrevious = await this.isPreviousSeason(season);
    const dataKey = isPrevious ? '$before_kick' : '$alunos_matriculados';

    const [componentStats] = await ComponentModel.aggregate<ComponentStats>([
      { $match: { season } },
      {
        $facet: {
          subjects: [
            { $group: { _id: null, total: { $sum: 1 } } },
            { $project: { _id: 0 } },
          ],
          teachers: [
            {
              $group: {
                _id: null,
                pratica: { $addToSet: '$pratica' },
                teoria: { $addToSet: '$teoria' },
              },
            },
            {
              $project: {
                teachers: { $setUnion: ['$teoria', '$pratica'] },
              },
            },
            { $unwind: '$teachers' },
            { $match: { teachers: { $ne: null } } },
            { $group: { _id: null, total: { $sum: 1 } } },
            { $project: { _id: 0 } },
          ],
          totalAlunos: [
            { $unwind: dataKey },
            { $group: { _id: null, alunos: { $addToSet: dataKey } } },
            { $unwind: '$alunos' },
            { $group: { _id: null, total: { $sum: 1 } } },
          ],
        },
      },
      {
        $addFields: {
          subjects: { $ifNull: [{ $arrayElemAt: ['$subjects.total', 0] }, 0] },
          teachers: { $ifNull: [{ $arrayElemAt: ['$teachers.total', 0] }, 0] },
          totalAlunos: {
            $ifNull: [{ $arrayElemAt: ['$totalAlunos.total', 0] }, 0],
          },
        },
      },
      { $project: { _id: 0, subjects: 1, teachers: 1, totalAlunos: 1 } },
    ]);

    const [users, currentAlunos, comments, enrollments] = await Promise.all([
      UserModel.countDocuments({ ra: { $exists: true } }),
      StudentModel.countDocuments({ season }),
      CommentModel.countDocuments({}),
      EnrollmentModel.countDocuments({
        conceito: { $in: GRADED_CONCEPTS },
      }),
    ]);

    return {
      comments,
      currentAlunos,
      enrollments,
      subjects: componentStats?.subjects ?? 0,
      teachers: componentStats?.teachers ?? 0,
      totalAlunos: componentStats?.totalAlunos ?? 0,
      users,
    };
  }

  async findOverview(season: string): Promise<StatsOverviewData> {
    this.logger.debug({ season }, 'Finding overview stats');

    const baseStages = await this.buildBaseStages({ season });
    const [result] = await ComponentModel.aggregate<StatsOverviewData>([
      ...baseStages,
      {
        $group: {
          _id: null,
          deficit: { $sum: '$deficit' },
        },
      },
      { $project: { _id: 0, deficit: 1 } },
    ]);

    return { deficit: result?.deficit ?? 0 };
  }

  async findClassesPage(
    query: StatsListQuery
  ): Promise<StatsListResult<StatsClassRow>> {
    this.logger.debug(
      {
        courseId: query.courseId,
        limit: query.limit,
        page: query.page,
        season: query.season,
        sort: query.sort,
        turno: query.turno,
      },
      'Finding classes stats page'
    );

    const baseStages = await this.buildBaseStages(query);
    const [result] = await ComponentModel.aggregate<
      StatsListResult<StatsClassRow>
    >([
      ...baseStages,
      {
        $facet: {
          data: [
            { $sort: { [query.sort]: -1 } },
            { $skip: query.page * query.limit },
            { $limit: query.limit },
            {
              $project: {
                deficit: 1,
                disciplina: 1,
                ratio: 1,
                requisicoes: 1,
                turma: 1,
                turno: 1,
                vagas: 1,
              },
            },
          ],
          total: [{ $count: 'total' }],
        },
      },
      {
        $addFields: {
          total: { $ifNull: [{ $arrayElemAt: ['$total.total', 0] }, 0] },
        },
      },
      { $project: { data: 1, total: 1 } },
    ]);

    if (result === undefined) {
      return { data: [], total: 0 };
    }

    return result;
  }

  async findSubjectsPage(
    query: StatsListQuery
  ): Promise<StatsListResult<StatsSubjectRow>> {
    this.logger.debug(
      {
        courseId: query.courseId,
        limit: query.limit,
        page: query.page,
        season: query.season,
        sort: query.sort,
        turno: query.turno,
      },
      'Finding subjects stats page'
    );

    const baseStages = await this.buildBaseStages(query);
    const [result] = await ComponentModel.aggregate<
      StatsListResult<StatsSubjectRow>
    >([
      ...baseStages,
      {
        $group: {
          _id: '$codigo',
          disciplina: { $first: '$disciplina' },
          requisicoes: { $sum: '$requisicoes' },
          vagas: { $sum: '$vagas' },
        },
      },
      {
        $project: {
          _id: 0,
          deficit: { $subtract: ['$requisicoes', '$vagas'] },
          disciplina: 1,
          ratio: { $divide: ['$requisicoes', '$vagas'] },
          requisicoes: 1,
          vagas: 1,
        },
      },
      {
        $facet: {
          data: [
            { $sort: { [query.sort]: -1 } },
            { $skip: query.page * query.limit },
            { $limit: query.limit },
            {
              $project: {
                deficit: 1,
                disciplina: 1,
                ratio: 1,
                requisicoes: 1,
                vagas: 1,
              },
            },
          ],
          total: [{ $count: 'total' }],
        },
      },
      {
        $addFields: {
          total: { $ifNull: [{ $arrayElemAt: ['$total.total', 0] }, 0] },
        },
      },
      { $project: { data: 1, total: 1 } },
    ]);

    if (result === undefined) {
      return { data: [], total: 0 };
    }

    return result;
  }

  async findCoursesPage(
    query: StatsListQuery
  ): Promise<StatsListResult<StatsCourseRow>> {
    this.logger.debug(
      {
        courseId: query.courseId,
        limit: query.limit,
        page: query.page,
        season: query.season,
        sort: query.sort,
        turno: query.turno,
      },
      'Finding courses stats page'
    );

    const baseStages = await this.buildBaseStages(query);
    const courseMatch: FilterQuery<Component> = {};
    if (query.turno) {
      courseMatch.turno = query.turno;
    }
    if (query.courseId !== undefined) {
      courseMatch.obrigatorias = query.courseId;
    }

    const [result] = await ComponentModel.aggregate<
      StatsListResult<StatsCourseRow>
    >([
      ...baseStages,
      { $unwind: '$obrigatorias' },
      { $match: courseMatch },
      {
        $group: {
          _id: '$obrigatorias',
          requisicoes: { $sum: '$requisicoes' },
          vagas: { $sum: '$vagas' },
        },
      },
      {
        $project: {
          _id: 1,
          deficit: { $subtract: ['$requisicoes', '$vagas'] },
          ratio: { $divide: ['$requisicoes', '$vagas'] },
          requisicoes: 1,
          vagas: 1,
        },
      },
      {
        $facet: {
          data: [
            { $sort: { [query.sort]: -1 } },
            { $skip: query.page * query.limit },
            { $limit: query.limit },
            {
              $project: {
                _id: 1,
                deficit: 1,
                ratio: 1,
                requisicoes: 1,
                vagas: 1,
              },
            },
          ],
          total: [{ $count: 'total' }],
        },
      },
      {
        $addFields: {
          total: { $ifNull: [{ $arrayElemAt: ['$total.total', 0] }, 0] },
        },
      },
      { $project: { data: 1, total: 1 } },
    ]);

    if (result === undefined) {
      return { data: [], total: 0 };
    }

    return result;
  }

  private async buildBaseStages(query: BaseQuery) {
    const match: FilterQuery<Component> = { season: query.season };

    if (query.turno) {
      match.turno = query.turno;
    }

    if (query.courseId !== undefined) {
      const interCourseIds = await this.findInterCourseIds();
      const obligatoryFilter: { $in: number[]; $nin?: number[] } = {
        $in: [query.courseId],
      };

      if (!interCourseIds.includes(query.courseId)) {
        obligatoryFilter.$nin = interCourseIds;
      }

      match.obrigatorias = obligatoryFilter;
    }

    const isPrevious = await this.isPreviousSeason(query.season);
    const dataKey = isPrevious ? '$before_kick' : '$alunos_matriculados';

    const stages: PipelineStage[] = [
      { $match: match },
      {
        $project: {
          codigo: 1,
          disciplina: 1,
          obrigatorias: 1,
          requisicoes: { $size: { $ifNull: [dataKey, []] } },
          turma: 1,
          turno: 1,
          vagas: 1,
        },
      },
      { $match: { vagas: { $gt: 0 } } },
      {
        $project: {
          codigo: 1,
          deficit: { $subtract: ['$requisicoes', '$vagas'] },
          disciplina: 1,
          obrigatorias: 1,
          ratio: { $divide: ['$requisicoes', '$vagas'] },
          requisicoes: 1,
          turma: 1,
          turno: 1,
          vagas: 1,
        },
      },
    ];

    return stages;
  }

  private async findInterCourseIds() {
    const rows = await StudentModel.aggregate<{ ids: number[] }>([
      { $unwind: '$cursos' },
      { $match: { 'cursos.id_curso': { $ne: null } } },
      {
        $project: {
          id_curso: '$cursos.id_curso',
          nome_curso: { $trim: { input: '$cursos.nome_curso' } },
        },
      },
      {
        $match: {
          nome_curso: { $in: INTERDISCIPLINARY_COURSE_NAMES },
        },
      },
      { $group: { _id: null, ids: { $addToSet: '$id_curso' } } },
    ]);

    if (rows.length === 0) {
      return [];
    }

    return rows[0].ids;
  }

  private async isPreviousSeason(season: string) {
    const count = await ComponentModel.countDocuments({
      before_kick: { $exists: true, $ne: [] },
      season,
    });

    return count > 0;
  }
}
