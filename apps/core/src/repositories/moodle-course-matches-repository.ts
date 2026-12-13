import type { Types } from 'mongoose';

import type {
  MOODLE_MATCH_CONFIDENCES,
  MOODLE_MATCH_STATUSES,
  MOODLE_MATCH_STRATEGIES,
} from '@/models/MoodleCourseMatch.js';
import { MoodleCourseMatchModel } from '@/models/MoodleCourseMatch.js';

import { BaseRepository } from './base-repository.js';
import type { BaseRepositoryOptions } from './base-repository.js';

export type UpsertMoodleCourseMatchInput = {
  moodleCourseId: number;
  season: string;
  courseName: string;
  status: (typeof MOODLE_MATCH_STATUSES)[number];
  strategy: (typeof MOODLE_MATCH_STRATEGIES)[number] | null;
  confidence: (typeof MOODLE_MATCH_CONFIDENCES)[number] | null;
  reason: string | null;
  components: Types.ObjectId[];
  candidates: Types.ObjectId[];
};

export class MoodleCourseMatchesRepository extends BaseRepository {
  constructor(options: BaseRepositoryOptions = {}) {
    super(options);
  }

  async findByCourseAndSeason(moodleCourseId: number, season: string) {
    this.logger.debug(
      { moodleCourseId, season },
      'Finding moodle course match'
    );

    return await MoodleCourseMatchModel.findOne({
      moodleCourseId,
      season,
    }).lean();
  }

  async upsertMatch(input: UpsertMoodleCourseMatchInput) {
    this.logger.debug(
      { moodleCourseId: input.moodleCourseId, season: input.season },
      'Persisting moodle course match'
    );

    return await MoodleCourseMatchModel.findOneAndUpdate(
      { moodleCourseId: input.moodleCourseId, season: input.season },
      {
        $set: {
          candidates: input.candidates,
          components: input.components,
          confidence: input.confidence,
          courseName: input.courseName,
          lastAttemptAt: new Date(),
          reason: input.reason,
          status: input.status,
          strategy: input.strategy,
        },
      },
      { new: true, upsert: true }
    ).lean();
  }
}
