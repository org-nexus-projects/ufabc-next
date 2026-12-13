import type { Types } from 'mongoose';

import { ACCENT_MAP } from '@/constants.js';
import { ComponentModel } from '@/models/Component.js';
import { escapeRegex } from '@/utils/escape-regex.js';

import { BaseRepository } from './base-repository.js';
import type { BaseRepositoryOptions } from './base-repository.js';

function buildAccentInsensitiveRegex(word: string): string {
  let pattern = '';
  for (const char of word.toLowerCase()) {
    pattern += ACCENT_MAP[char] ?? escapeRegex(char);
  }
  return pattern;
}

export type ComponentCandidate = {
  _id: Types.ObjectId;
  codigo: string;
  disciplina: string;
  season: string;
  turma: string;
  turno: string;
  campus: string;
  uf_cod_turma: string;
  teoria: Types.ObjectId | null;
  pratica: Types.ObjectId | null;
};

const CANDIDATE_PROJECTION = {
  _id: 1,
  campus: 1,
  codigo: 1,
  disciplina: 1,
  pratica: 1,
  season: 1,
  teoria: 1,
  turma: 1,
  turno: 1,
  uf_cod_turma: 1,
} as const;

export type ComponentsRepositoryOptions = BaseRepositoryOptions & {
  model?: typeof ComponentModel;
};

export class ComponentsRepository extends BaseRepository {
  private readonly model: typeof ComponentModel;

  constructor({ model, ...options }: ComponentsRepositoryOptions = {}) {
    super(options);
    this.model = model ?? ComponentModel;
  }

  buildCodigoPrefixConditions(codes: string[]) {
    const conditions: Array<Record<string, unknown>> = [];

    for (const code of codes) {
      conditions.push({
        codigo: { $regex: `^${escapeRegex(code)}(-\\d{1,2})?$` },
      });
    }

    return conditions;
  }

  async findManyByUfCodTurma(
    tokens: string[],
    season: string
  ): Promise<ComponentCandidate[]> {
    this.logger.debug({ season, tokens }, 'Finding components by uf_cod_turma');

    return await this.model
      .find({ season, uf_cod_turma: { $in: tokens } })
      .select(CANDIDATE_PROJECTION)
      .sort({ turma: 1 })
      .lean<ComponentCandidate[]>();
  }

  async findManyByCodigoPrefixes(
    codes: string[],
    season: string
  ): Promise<ComponentCandidate[]> {
    this.logger.debug(
      { codes, season },
      'Finding components by codigo prefix'
    );

    if (codes.length === 0) {
      return [];
    }

    return await this.model
      .find({
        $or: this.buildCodigoPrefixConditions(codes),
        season,
      })
      .select(CANDIDATE_PROJECTION)
      .sort({ turma: 1 })
      .lean<ComponentCandidate[]>();
  }

  async findManyBySubjectIds(
    subjectIds: Types.ObjectId[],
    season: string
  ): Promise<ComponentCandidate[]> {
    this.logger.debug(
      { season, subjectIds },
      'Finding components by subject'
    );

    if (subjectIds.length === 0) {
      return [];
    }

    return await this.model
      .find({ season, subject: { $in: subjectIds } })
      .select(CANDIDATE_PROJECTION)
      .sort({ turma: 1 })
      .lean<ComponentCandidate[]>();
  }

  async findManyByDisciplinaKeywords(
    keywords: string[],
    season: string
  ): Promise<ComponentCandidate[]> {
    this.logger.debug(
      { keywords, season },
      'Finding components by disciplina keywords'
    );

    if (keywords.length === 0) {
      return [];
    }

    const regexConditions: Array<Record<string, unknown>> = [];
    for (const keyword of keywords) {
      regexConditions.push({
        disciplina: { $regex: buildAccentInsensitiveRegex(keyword) },
      });
    }

    return await this.model
      .find({ $and: regexConditions, season })
      .select(CANDIDATE_PROJECTION)
      .sort({ turma: 1 })
      .lean<ComponentCandidate[]>();
  }

  async findManyByIds(ids: string[]): Promise<ComponentCandidate[]> {
    this.logger.debug({ count: ids.length }, 'Finding components by ids');

    if (ids.length === 0) {
      return [];
    }

    return await this.model
      .find({ _id: { $in: ids } })
      .select(CANDIDATE_PROJECTION)
      .lean<ComponentCandidate[]>();
  }

  async findManyIdsByEnrolledStudent(
    ids: string[],
    ra: number
  ): Promise<string[]> {
    this.logger.debug({ count: ids.length, ra }, 'Finding components by RA');

    if (ids.length === 0) {
      return [];
    }

    const rows = await this.model
      .find({ _id: { $in: ids }, alunos_matriculados: ra })
      .select({ _id: 1 })
      .lean<Array<{ _id: Types.ObjectId }>>();

    const matchedIds: string[] = [];
    for (const row of rows) {
      matchedIds.push(row._id.toString());
    }
    return matchedIds;
  }

  async setMoodleCourseIdForMany(
    componentIds: string[],
    moodleCourseId: number
  ): Promise<void> {
    this.logger.debug(
      { count: componentIds.length, moodleCourseId },
      'Setting moodleCourseId on components'
    );

    if (componentIds.length === 0) {
      return;
    }

    await this.model.updateMany(
      { _id: { $in: componentIds } },
      { $set: { moodleCourseId } }
    );
  }

  async findById(componentId: Types.ObjectId) {
    this.logger.debug({ componentId }, 'Finding component by id');

    return await this.model.findById(componentId);
  }

  async findLeanById(componentId: Types.ObjectId) {
    this.logger.debug({ componentId }, 'Finding lean component by id');

    return await this.model.findById(componentId).lean();
  }

  async findLeanByClassroomCode(season: string, classroomCode: string) {
    this.logger.debug({ classroomCode, season }, 'Finding component by code');

    return await this.model
      .findOne({ season, uf_cod_turma: classroomCode })
      .select('_id')
      .lean();
  }

  async findLeanByOriginKey(originKey: string, season: string) {
    this.logger.debug({ originKey, season }, 'Finding component by origin key');

    return await this.model
      .findOne({ origin_key: originKey, season })
      .populate<{ teoria: { name: string } | null }>('teoria', 'name')
      .lean();
  }

  async findLatestLeanByOriginKey(originKey: string) {
    this.logger.debug({ originKey }, 'Finding latest component by origin key');

    return await this.model
      .findOne({ origin_key: originKey })
      .sort({ quad: -1, year: -1 })
      .populate<{ teoria: { name: string } | null }>('teoria', 'name')
      .lean();
  }
}
