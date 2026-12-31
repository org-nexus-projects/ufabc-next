import type {
  PipelineStage,
  QueryFilter as FilterQuery,
  Types,
} from 'mongoose';

import { ACCENT_MAP, INTERDISCIPLINARY_COURSE_NAMES } from '@/constants.js';
import { ComponentModel } from '@/models/Component.js';
import type { Component, ComponentDocument } from '@/models/Component.js';
import { StudentModel } from '@/models/Student.js';
import type { ComponentStatsListQuery } from '@/schemas/v2/components.js';
import { escapeRegex } from '@/utils/escape-regex.js';

import { BaseRepository } from './base-repository.js';

function buildAccentInsensitiveRegex(word: string): string {
  let pattern = '';
  for (const char of word.toLowerCase()) {
    pattern += ACCENT_MAP[char] ?? escapeRegex(char);
  }
  return pattern;
}

// most recent season first, so archive matching prefers the latest offering
const MOST_RECENT_SEASON_FIRST = { quad: -1 as const, year: -1 as const };

export type LeanPopulatedComponent = Omit<
  Component,
  'teoria' | 'pratica' | 'subject'
> & {
  _id: Types.ObjectId;
  teoria: { _id: Types.ObjectId; name: string } | null;
  pratica: { _id: Types.ObjectId; name: string } | null;
  subject: { _id: Types.ObjectId; name: string } | null;
};

export type LeanComponentForEnrollment = {
  campus?: string | null;
  codigo: string;
  disciplina: string;
  disciplina_id?: number | null;
  groupURL?: string | null;
  season: string;
  turma: string;
  turno: string;
  uf_cod_turma: string;
};

export type ComponentClassStatsRow = {
  deficit: number;
  disciplina: string;
  ratio: number;
  requisicoes: number;
  turma: string;
  turno: 'diurno' | 'noturno';
  vagas: number;
};

export type ComponentSubjectStatsRow = {
  deficit: number;
  disciplina: string;
  ratio: number;
  requisicoes: number;
  vagas: number;
};

export type ComponentCourseStatsRow = {
  _id: number;
  deficit: number;
  ratio: number;
  requisicoes: number;
  vagas: number;
};

export type ComponentUsageMetrics = {
  subjects: number;
  teachers: number;
  totalAlunos: number;
};

export type ComponentOverviewStats = {
  deficit: number;
};

export type ComponentStatsListResult<T> = {
  data: T[];
  total: number;
};

type ComponentStatsBaseQuery = Pick<
  ComponentStatsListQuery,
  'courseId' | 'season' | 'turno'
>;

export class ComponentsRepository extends BaseRepository {
  async findByCodigo(
    codigo: string,
    filter: Record<string, unknown> = {}
  ): Promise<ComponentDocument | null> {
    this.logger.debug({ codigo, filter }, 'Finding component by codigo');

    return await ComponentModel.findOne({
      codigo,
      ...filter,
    }).sort(MOST_RECENT_SEASON_FIRST);
  }

  async findByDisciplinaKeywords(
    keywords: string[],
    filter: Record<string, unknown> = {}
  ): Promise<ComponentDocument | null> {
    if (keywords.length === 0) {
      return null;
    }

    this.logger.debug(
      { filter, keywords },
      'Finding component by disciplina keywords'
    );

    const regexConditions = keywords.map((keyword) => ({
      disciplina: { $regex: buildAccentInsensitiveRegex(keyword) },
    }));

    return await ComponentModel.findOne({
      $and: regexConditions,
      ...filter,
    }).sort(MOST_RECENT_SEASON_FIRST);
  }

  async setMoodleCourseId(
    componentId: Types.ObjectId,
    moodleCourseId: number
  ): Promise<void> {
    this.logger.debug(
      { componentId, moodleCourseId },
      'Setting moodleCourseId on component'
    );

    await ComponentModel.findByIdAndUpdate(componentId, {
      $set: { moodleCourseId },
    });
  }

  async findById(componentId: Types.ObjectId) {
    this.logger.debug({ componentId }, 'Finding component by id');

    return await ComponentModel.findById(componentId);
  }

  async findLeanBySeasonKeys(
    season: string,
    ufCodTurmas: Array<string | null | undefined>,
    disciplinaIds: Array<number | null | undefined>
  ) {
    this.logger.debug(
      { season, count: ufCodTurmas.length + disciplinaIds.length },
      'Finding components by season keys'
    );

    const components = await ComponentModel.find({
      season,
      $or: [
        { uf_cod_turma: { $in: ufCodTurmas } },
        { disciplina_id: { $in: disciplinaIds } },
      ],
    })
      .select(
        'campus codigo disciplina disciplina_id groupURL season turma turno uf_cod_turma'
      )
      .lean();

    return components as unknown as LeanComponentForEnrollment[];
  }

  async findLeanByClassroomCode(season: string, classroomCode: string) {
    this.logger.debug({ classroomCode, season }, 'Finding component by code');

    return await ComponentModel.findOne({ season, uf_cod_turma: classroomCode })
      .select(
        'campus disciplina disciplina_id pratica subject teoria turma turno uf_cod_turma'
      )
      .lean();
  }

  async findLeanById(componentId: Types.ObjectId) {
    this.logger.debug({ componentId }, 'Finding lean component by id');

    return await ComponentModel.findById(componentId).lean();
  }

  async findLeanByOriginKey(originKey: string, season: string) {
    this.logger.debug({ originKey, season }, 'Finding component by origin key');

    return await ComponentModel.findOne({ origin_key: originKey, season })
      .populate<{ teoria: { name: string } | null }>('teoria', 'name')
      .lean();
  }

  async findLatestLeanByOriginKey(originKey: string) {
    this.logger.debug({ originKey }, 'Finding latest component by origin key');

    return await ComponentModel.findOne({ origin_key: originKey })
      .sort(MOST_RECENT_SEASON_FIRST)
      .populate<{ teoria: { name: string } | null }>('teoria', 'name')
      .lean();
  }

  async updateEnrolledStudents(
    originKey: string,
    season: string,
    studentIds: number[]
  ) {
    this.logger.debug(
      { count: studentIds.length, originKey, season },
      'Updating enrolled students'
    );

    const result = await ComponentModel.updateOne(
      { origin_key: originKey, season },
      { $set: { alunos_matriculados: studentIds } }
    );

    return result.matchedCount > 0;
  }

  async findPopulatedBySeason(season: string) {
    this.logger.debug({ season }, 'Finding populated components by season');

    return await ComponentModel.find({ season })
      .populate<{ teoria: LeanPopulatedComponent['teoria'] }>('teoria', 'name')
      .populate<{ pratica: LeanPopulatedComponent['pratica'] }>(
        'pratica',
        'name'
      )
      .populate<{ subject: LeanPopulatedComponent['subject'] }>(
        'subject',
        'name'
      )
      .lean<LeanPopulatedComponent[]>({ defaults: false });
  }

  async findLeanByDisciplinaIdAndSeason(disciplinaId: number, season: string) {
    this.logger.debug(
      { disciplinaId, season },
      'Finding lean component by disciplina id and season'
    );

    return await ComponentModel.findOne({
      disciplina_id: disciplinaId,
      season,
    }).lean();
  }

  async findLeanByOriginKeyAndSeason(originKey: string, season: string) {
    this.logger.debug({ originKey, season }, 'Finding component group url');

    return await ComponentModel.findOne({ origin_key: originKey, season })
      .select('groupURL')
      .lean();
  }

  async aggregatePendingGroupUrl(season: string) {
    this.logger.debug({ season }, 'Aggregating pending group url components');

    return await ComponentModel.aggregate([
      {
        $match: {
          $or: [{ groupURL: null }, { groupURL: { $exists: false } }],
          season,
        },
      },
      {
        $lookup: {
          as: 'teoriaTeacher',
          foreignField: '_id',
          from: 'teachers',
          localField: 'teoria',
        },
      },
      {
        $lookup: {
          as: 'praticaTeacher',
          foreignField: '_id',
          from: 'teachers',
          localField: 'pratica',
        },
      },
      {
        $addFields: {
          amount_studentsId: {
            $size: {
              $ifNull: ['$alunos_matriculados', []],
            },
          },
        },
      },
      {
        $group: {
          _id: '$codigo',
          allStudentsInGroup: { $addToSet: '$alunos_matriculados' },
          components: {
            $push: {
              amount_studentsId: '$$ROOT.quantidade_alunos_matriculados',
              component_code: '$codigo',
              disciplina_id: '$disciplina_id',
              nome: '$disciplina',
              pratica: { $arrayElemAt: ['$praticaTeacher.name', 0] },
              teoria: { $arrayElemAt: ['$teoriaTeacher.name', 0] },
              turma: '$turma',
              uf_cod_turma: '$uf_cod_turma',
              origin_key: '$origin_key',
              vagas: '$vagas',
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          amount_subject_students: {
            $size: {
              $reduce: {
                in: { $setUnion: ['$$value', '$$this'] },
                initialValue: [],
                input: '$allStudentsInGroup',
              },
            },
          },
          codigo: '$_id',
          components: 1,
        },
      },
      { $sort: { amount_subject_students: -1 } },
    ]);
  }

  async findUsageMetrics(season: string): Promise<ComponentUsageMetrics> {
    this.logger.debug({ season }, 'Finding component usage metrics');

    const isPrevious = await this.isPreviousSeason(season);
    const dataKey = isPrevious ? '$before_kick' : '$alunos_matriculados';

    const [componentMetrics] =
      await ComponentModel.aggregate<ComponentUsageMetrics>([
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
            subjects: {
              $ifNull: [{ $arrayElemAt: ['$subjects.total', 0] }, 0],
            },
            teachers: {
              $ifNull: [{ $arrayElemAt: ['$teachers.total', 0] }, 0],
            },
            totalAlunos: {
              $ifNull: [{ $arrayElemAt: ['$totalAlunos.total', 0] }, 0],
            },
          },
        },
        { $project: { _id: 0, subjects: 1, teachers: 1, totalAlunos: 1 } },
      ]);

    return {
      subjects: componentMetrics?.subjects ?? 0,
      teachers: componentMetrics?.teachers ?? 0,
      totalAlunos: componentMetrics?.totalAlunos ?? 0,
    };
  }

  async findStatsOverview(season: string): Promise<ComponentOverviewStats> {
    this.logger.debug({ season }, 'Finding component stats overview');

    const baseStages = await this.buildStatsBaseStages({ season });
    const [result] = await ComponentModel.aggregate<ComponentOverviewStats>([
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

  async findClassStatsPage(
    query: ComponentStatsListQuery
  ): Promise<ComponentStatsListResult<ComponentClassStatsRow>> {
    this.logger.debug(
      {
        courseId: query.courseId,
        limit: query.limit,
        page: query.page,
        season: query.season,
        sort: query.sort,
        turno: query.turno,
      },
      'Finding class stats page'
    );

    const baseStages = await this.buildStatsBaseStages(query);
    const [result] = await ComponentModel.aggregate<
      ComponentStatsListResult<ComponentClassStatsRow>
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

  async findSubjectStatsPage(
    query: ComponentStatsListQuery
  ): Promise<ComponentStatsListResult<ComponentSubjectStatsRow>> {
    this.logger.debug(
      {
        courseId: query.courseId,
        limit: query.limit,
        page: query.page,
        season: query.season,
        sort: query.sort,
        turno: query.turno,
      },
      'Finding subject stats page'
    );

    const baseStages = await this.buildStatsBaseStages(query);
    const [result] = await ComponentModel.aggregate<
      ComponentStatsListResult<ComponentSubjectStatsRow>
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

  async findCourseStatsPage(
    query: ComponentStatsListQuery
  ): Promise<ComponentStatsListResult<ComponentCourseStatsRow>> {
    this.logger.debug(
      {
        courseId: query.courseId,
        limit: query.limit,
        page: query.page,
        season: query.season,
        sort: query.sort,
        turno: query.turno,
      },
      'Finding course stats page'
    );

    const baseStages = await this.buildStatsBaseStages(query);
    const courseMatch: FilterQuery<Component> = {};
    if (query.turno) {
      courseMatch.turno = query.turno;
    }
    if (query.courseId !== undefined) {
      courseMatch.obrigatorias = query.courseId;
    }

    const [result] = await ComponentModel.aggregate<
      ComponentStatsListResult<ComponentCourseStatsRow>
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

  private async buildStatsBaseStages(query: ComponentStatsBaseQuery) {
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
