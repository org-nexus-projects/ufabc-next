import type { Types } from 'mongoose';

import { ACCENT_MAP } from '@/constants.js';
import { ComponentModel } from '@/models/Component.js';
import type { ComponentDocument } from '@/models/Component.js';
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

  async findLeanByClassroomCode(season: string, classroomCode: string) {
    this.logger.debug({ classroomCode, season }, 'Finding component by code');

    return await ComponentModel.findOne({ season, uf_cod_turma: classroomCode })
      .select('_id')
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

  async updateEnrolledStudents({
    capturedAt,
    componentId,
    studentIds,
  }: {
    capturedAt: Date;
    componentId: Types.ObjectId;
    studentIds: number[];
  }) {
    this.logger.debug(
      { capturedAt, componentId, count: studentIds.length },
      'Updating enrolled students'
    );

    // a delivery older than the saved list matches nothing
    const result = await ComponentModel.updateOne(
      {
        _id: componentId,
        $or: [
          { enrollments_captured_at: null },
          { enrollments_captured_at: { $lt: capturedAt } },
        ],
      },
      {
        $set: {
          alunos_matriculados: studentIds,
          enrollments_captured_at: capturedAt,
        },
      }
    );

    return result.matchedCount > 0;
  }
}
