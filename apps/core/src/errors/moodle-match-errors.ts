import { UnrecoverableError } from 'bullmq';

import type {
  MatchOutcome,
  MoodleCourseFacts,
} from '@/domain/moodle-course-match-domain.js';

export const MOODLE_MATCH_ERROR_CODES = {
  ambiguous: 'MOODLE_MATCH_AMBIGUOUS',
  notADiscipline: 'MOODLE_MATCH_NOT_A_DISCIPLINE',
  unmatched: 'MOODLE_MATCH_UNMATCHED',
} as const;

export class MoodleMatchError extends UnrecoverableError {
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    details: Record<string, unknown> = {}
  ) {
    super(`[${code}] ${message}`);
    this.name = 'MoodleMatchError';
    this.code = code;
    this.details = details;
  }
}

export function createMoodleMatchError(
  outcome: Exclude<MatchOutcome, { status: 'matched' }>,
  course: MoodleCourseFacts
): MoodleMatchError {
  if (outcome.status === 'ambiguous') {
    const candidateCodes: string[] = [];
    for (const candidate of outcome.candidates) {
      candidateCodes.push(candidate.ufCodTurma);
    }

    return new MoodleMatchError(
      MOODLE_MATCH_ERROR_CODES.ambiguous,
      `"${course.fullname}" (id: ${course.id}) matched ${outcome.candidates.length} components: ${candidateCodes.join(', ')}. No evidence selects one.`,
      {
        candidateCodes,
        courseId: course.id,
        courseName: course.fullname,
        strategy: outcome.strategy,
      }
    );
  }

  if (outcome.status === 'not_a_discipline') {
    return new MoodleMatchError(
      MOODLE_MATCH_ERROR_CODES.notADiscipline,
      `"${course.fullname}" (id: ${course.id}) is not a discipline offering: no code, subject, teacher or discipline name.`,
      { courseId: course.id, courseName: course.fullname, reason: outcome.reason }
    );
  }

  return new MoodleMatchError(
    MOODLE_MATCH_ERROR_CODES.unmatched,
    `"${course.fullname}" (id: ${course.id}) matched no component (reason: ${outcome.reason}).`,
    { courseId: course.id, courseName: course.fullname, reason: outcome.reason }
  );
}
