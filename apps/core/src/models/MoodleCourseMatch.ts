import { type InferSchemaType, Schema, Types, model } from 'mongoose';

export const MOODLE_MATCH_STATUSES = [
  'matched',
  'ambiguous',
  'unmatched',
  'not_a_discipline',
] as const;

export const MOODLE_MATCH_STRATEGIES = [
  'cache',
  'uf_cod_turma',
  'codigo',
  'subject',
  'keywords',
] as const;

export const MOODLE_MATCH_CONFIDENCES = [
  'exact',
  'structural',
  'fuzzy',
] as const;

const moodleCourseMatchSchema = new Schema(
  {
    moodleCourseId: { type: Number, required: true },
    season: { type: String, required: true },
    courseName: { type: String, required: true },
    status: {
      type: String,
      enum: MOODLE_MATCH_STATUSES,
      required: true,
    },
    strategy: {
      type: String,
      enum: MOODLE_MATCH_STRATEGIES,
      default: null,
    },
    confidence: {
      type: String,
      enum: MOODLE_MATCH_CONFIDENCES,
      default: null,
    },
    reason: { type: String, default: null },
    components: {
      type: [Types.ObjectId],
      ref: 'disciplinas',
      default: [],
    },
    candidates: {
      type: [Types.ObjectId],
      ref: 'disciplinas',
      default: [],
    },
    lastAttemptAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false }
);

moodleCourseMatchSchema.index(
  { moodleCourseId: 1, season: 1 },
  { unique: true, name: 'MoodleCourseMatchCourseSeasonIndex' }
);

export type MoodleCourseMatch = InferSchemaType<
  typeof moodleCourseMatchSchema
>;

export const MoodleCourseMatchModel = model(
  'moodle_course_matches',
  moodleCourseMatchSchema,
  'moodle_course_matches'
);
