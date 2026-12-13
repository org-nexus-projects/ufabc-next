import { Types } from 'mongoose';

import {
  type CourseFacts,
  type CourseSignals,
  MoodleCourseSignals,
} from '@/domain/moodle-course-signals-domain.js';
import { SubjectAliasDomain } from '@/domain/subject-alias-domain.js';
import { findTeacher } from '@/models/Teacher.js';
import type { ComponentCandidate } from '@/repositories/components-repository.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import type { UpsertMoodleCourseMatchInput } from '@/repositories/moodle-course-matches-repository.js';
import { MoodleCourseMatchesRepository } from '@/repositories/moodle-course-matches-repository.js';
import type { SubjectsLookup } from '@/repositories/subjects-repository.js';
import { SubjectsRepository } from '@/repositories/subjects-repository.js';
import { logger as baseLogger } from '@/utils/logger.js';

export type MoodleCourseFacts = CourseFacts & { id: number };

export type MatchStrategy =
  | 'cache'
  | 'uf_cod_turma'
  | 'codigo'
  | 'subject'
  | 'keywords';

export type MatchConfidence = 'exact' | 'structural' | 'fuzzy';

export type ComponentSummary = {
  id: string;
  codigo: string;
  disciplina: string;
  turma: string;
  turno: string;
  campus: string;
  ufCodTurma: string;
  season: string;
};

export type MatchOutcome =
  | {
      status: 'matched';
      strategy: MatchStrategy;
      confidence: MatchConfidence;
      components: ComponentSummary[];
    }
  | {
      status: 'ambiguous';
      strategy: MatchStrategy;
      candidates: ComponentSummary[];
    }
  | { status: 'unmatched'; reason: 'season-not-found' | 'no-candidates' }
  | { status: 'not_a_discipline'; reason: 'no-discipline-signals' };

export type MatchOptions = {
  teacherNames?: string[];
  requestingRa?: number;
};

export type ComponentsLookup = {
  findManyByIds(ids: string[]): Promise<ComponentCandidate[]>;
  findManyByUfCodTurma(
    tokens: string[],
    season: string
  ): Promise<ComponentCandidate[]>;
  findManyByCodigoPrefixes(
    codes: string[],
    season: string
  ): Promise<ComponentCandidate[]>;
  findManyBySubjectIds(
    subjectIds: Types.ObjectId[],
    season: string
  ): Promise<ComponentCandidate[]>;
  findManyByDisciplinaKeywords(
    keywords: string[],
    season: string
  ): Promise<ComponentCandidate[]>;
  findManyIdsByEnrolledStudent(ids: string[], ra: number): Promise<string[]>;
  setMoodleCourseIdForMany(
    componentIds: string[],
    moodleCourseId: number
  ): Promise<void>;
};

export type MatchStore = {
  findByCourseAndSeason(
    moodleCourseId: number,
    season: string
  ): Promise<StoredMatch | null>;
  upsertMatch(input: UpsertMoodleCourseMatchInput): Promise<unknown>;
};

export type StoredMatch = {
  status: string;
  components?: Array<{ toString(): string }>;
};

export type MoodleCourseMatchDomainOptions = {
  globalTraceId?: string;
  componentsRepository?: ComponentsLookup;
  matchesRepository?: MatchStore;
  subjectsRepository?: SubjectsLookup;
  signals?: MoodleCourseSignals;
  subjectAliasDomain?: SubjectAliasDomain;
};

const UNKNOWN_SEASON = 'unknown';

const sharedSubjectAliasDomain = new SubjectAliasDomain();

export class MoodleCourseMatchDomain {
  private readonly logger;
  private readonly componentsRepository: ComponentsLookup;
  private readonly matchesRepository: MatchStore;
  private readonly subjectsRepository: SubjectsLookup;
  private readonly signals: MoodleCourseSignals;
  private readonly subjectAlias: SubjectAliasDomain;

  constructor({
    globalTraceId,
    componentsRepository,
    matchesRepository,
    subjectsRepository,
    signals,
    subjectAliasDomain,
  }: MoodleCourseMatchDomainOptions = {}) {
    this.logger = baseLogger.child({
      component: 'MoodleCourseMatchDomain',
      globalTraceId,
    });
    this.componentsRepository =
      componentsRepository ?? new ComponentsRepository({ globalTraceId });
    this.matchesRepository =
      matchesRepository ?? new MoodleCourseMatchesRepository({ globalTraceId });
    this.subjectsRepository =
      subjectsRepository ?? new SubjectsRepository({ globalTraceId });
    this.signals = signals ?? new MoodleCourseSignals();
    this.subjectAlias = subjectAliasDomain ?? sharedSubjectAliasDomain;
  }

  async match(
    course: MoodleCourseFacts,
    options: MatchOptions = {}
  ): Promise<MatchOutcome> {
    const startedAt = Date.now();
    const teacherNames = options.teacherNames ?? [];
    const signals = this.signals.deriveSignals(course, teacherNames);

    if (!signals.season) {
      const outcome: MatchOutcome = {
        reason: 'season-not-found',
        status: 'unmatched',
      };
      await this.recordOutcome(course, signals, outcome, null, [], startedAt);
      return outcome;
    }

    const season = `${signals.season.year}:${signals.season.quad}`;
    const cachedOutcome = await this.tryCachedMatch(course, season);
    if (cachedOutcome) {
      await this.recordOutcome(
        course,
        signals,
        cachedOutcome,
        season,
        [],
        startedAt
      );
      return cachedOutcome;
    }

    const teacherIds = await this.resolveTeacherIds(
      teacherNames
    );
    const base = await this.loadBaseCandidates(signals, season);

    if (base.candidates.length === 0) {
      const hasDisciplineSignal =
        teacherIds.length > 0 ||
        signals.codigoCandidates.length > 0 ||
        signals.ufCodTurmaTokens.length > 0 ||
        signals.keywords.length >= 2 ||
        base.aliasMatched;

      const outcome: MatchOutcome = hasDisciplineSignal
        ? { reason: 'no-candidates', status: 'unmatched' }
        : { reason: 'no-discipline-signals', status: 'not_a_discipline' };

      await this.recordOutcome(
        course,
        signals,
        outcome,
        season,
        teacherIds,
        startedAt
      );
      return outcome;
    }

    const narrowed = await this.narrowCandidates(
      base.candidates,
      signals,
      course.fullname,
      teacherIds,
      options.requestingRa
    );

    if (narrowed.length === 1) {
      const outcome: MatchOutcome = {
        components: [
          this.toComponentSummary(narrowed[0]),
        ],
        confidence: this.confidenceFor(base.strategy),
        status: 'matched',
        strategy: base.strategy,
      };
      await this.recordOutcome(
        course,
        signals,
        outcome,
        season,
        teacherIds,
        startedAt
      );
      return outcome;
    }

    const multiTurma = this.describeMultiTurmaMatch(
      narrowed,
      course.fullname
    );
    if (multiTurma) {
      const outcome: MatchOutcome = {
        components: multiTurma,
        confidence: this.confidenceFor(base.strategy),
        status: 'matched',
        strategy: base.strategy,
      };
      await this.recordOutcome(
        course,
        signals,
        outcome,
        season,
        teacherIds,
        startedAt
      );
      return outcome;
    }

    const outcome: MatchOutcome = {
      candidates: narrowed.map((candidate) =>
        this.toComponentSummary(candidate)
      ),
      status: 'ambiguous',
      strategy: base.strategy,
    };
    await this.recordOutcome(
      course,
      signals,
      outcome,
      season,
      teacherIds,
      startedAt
    );
    return outcome;
  }

  private confidenceFor(strategy: MatchStrategy): MatchConfidence {
    if (strategy === 'cache' || strategy === 'uf_cod_turma') {
      return 'exact';
    }
    if (strategy === 'codigo' || strategy === 'subject') {
      return 'structural';
    }
    return 'fuzzy';
  }

  private toComponentSummary(
    candidate: ComponentCandidate
  ): ComponentSummary {
    return {
      campus: candidate.campus,
      codigo: candidate.codigo,
      disciplina: candidate.disciplina,
      id: candidate._id.toString(),
      season: candidate.season,
      turma: candidate.turma,
      turno: candidate.turno,
      ufCodTurma: candidate.uf_cod_turma,
    };
  }

  private async tryCachedMatch(
    course: MoodleCourseFacts,
    season: string
  ): Promise<MatchOutcome | null> {
    const cached = await this.matchesRepository.findByCourseAndSeason(
      course.id,
      season
    );

    if (!cached || cached.status !== 'matched') {
      return null;
    }

    const { components: storedComponentIds } = cached;
    if (storedComponentIds === undefined || storedComponentIds.length === 0) {
      return null;
    }

    const cachedIds: string[] = [];
    for (const componentId of storedComponentIds) {
      cachedIds.push(componentId.toString());
    }

    const components =
      await this.componentsRepository.findManyByIds(cachedIds);
    if (components.length !== cachedIds.length) {
      return null;
    }

    for (const component of components) {
      if (component.season !== season) {
        return null;
      }
    }

    return {
      components: components.map((component) =>
        this.toComponentSummary(component)
      ),
      confidence: 'exact',
      status: 'matched',
      strategy: 'cache',
    };
  }

  private async resolveTeacherIds(
    teacherNames: string[]
  ): Promise<string[]> {
    const teacherIds: string[] = [];

    for (const teacherName of teacherNames) {
      const teacherId = await findTeacher(teacherName, {
        createIfMissing: false,
      });
      if (teacherId) {
        teacherIds.push(teacherId.toString());
      }
    }

    return [...new Set(teacherIds)];
  }

  private async loadBaseCandidates(
    signals: CourseSignals,
    season: string
  ): Promise<{
    strategy: MatchStrategy;
    candidates: ComponentCandidate[];
    aliasMatched: boolean;
  }> {
    if (signals.ufCodTurmaTokens.length > 0) {
      const candidates = await this.componentsRepository.findManyByUfCodTurma(
        signals.ufCodTurmaTokens,
        season
      );
      if (candidates.length > 0) {
        return { aliasMatched: false, candidates, strategy: 'uf_cod_turma' };
      }
    }

    if (signals.codigoCandidates.length > 0) {
      const candidates =
        await this.componentsRepository.findManyByCodigoPrefixes(
          signals.codigoCandidates,
          season
        );
      if (candidates.length > 0) {
        return { aliasMatched: false, candidates, strategy: 'codigo' };
      }
    }

    const subjectIds = await this.subjectAlias.resolveSubjectIds(
      signals.aliasTokens,
      this.subjectsRepository
    );
    if (subjectIds.length > 0) {
      const candidates = await this.componentsRepository.findManyBySubjectIds(
        subjectIds,
        season
      );
      if (candidates.length > 0) {
        return { aliasMatched: true, candidates, strategy: 'subject' };
      }
      return { aliasMatched: true, candidates: [], strategy: 'subject' };
    }

    if (signals.keywords.length >= 2) {
      const candidates = await this.loadByKeywordWindows(
        signals.keywords,
        season
      );
      if (candidates.length > 0) {
        return { aliasMatched: false, candidates, strategy: 'keywords' };
      }
    }

    return { aliasMatched: false, candidates: [], strategy: 'keywords' };
  }

  private async loadByKeywordWindows(
    keywords: string[],
    season: string
  ): Promise<ComponentCandidate[]> {
    for (let count = keywords.length; count >= 1; count -= 1) {
      for (let start = 0; start + count <= keywords.length; start += 1) {
        const subset = keywords.slice(start, start + count);
        const candidates =
          await this.componentsRepository.findManyByDisciplinaKeywords(
            subset,
            season
          );
        if (candidates.length > 0) {
          return candidates;
        }
      }
    }

    return [];
  }

  private async narrowCandidates(
    candidates: ComponentCandidate[],
    signals: CourseSignals,
    courseName: string,
    teacherIds: string[],
    requestingRa: number | undefined
  ): Promise<ComponentCandidate[]> {
    let current = candidates;

    if (current.length > 1) {
      const mentioned = this.filterMentionedComponents(
        current,
        courseName
      );
      if (mentioned.length === 1) {
        current = mentioned;
      }
    }

    if (current.length > 1 && signals.turno) {
      const byTurno = this.filterByTurno(
        current,
        signals.turno
      );
      if (byTurno.length > 0) {
        current = byTurno;
      }
    }

    if (current.length > 1 && signals.campus) {
      const byCampus = this.filterByCampus(
        current,
        signals.campus
      );
      if (byCampus.length > 0) {
        current = byCampus;
      }
    }

    if (current.length > 1 && teacherIds.length > 0) {
      const byTeacher = this.filterByTeacher(
        current,
        teacherIds
      );
      if (byTeacher.length > 0) {
        current = byTeacher;
      }
    }

    if (current.length > 1 && requestingRa !== undefined) {
      current = await this.filterByRequesterRa(current, requestingRa);
    }

    return current;
  }

  private filterMentionedComponents(
    candidates: ComponentCandidate[],
    courseName: string
  ): ComponentCandidate[] {
    const mentioned: ComponentCandidate[] = [];

    for (const candidate of candidates) {
      if (
        this.signals.isComponentMentionedInCourse(courseName, candidate)
      ) {
        mentioned.push(candidate);
      }
    }

    return mentioned;
  }

  private filterByTurno(
    candidates: ComponentCandidate[],
    turno: 'diurno' | 'noturno'
  ): ComponentCandidate[] {
    const filtered: ComponentCandidate[] = [];

    for (const candidate of candidates) {
      if (candidate.turno === turno) {
        filtered.push(candidate);
      }
    }

    return filtered;
  }

  private filterByCampus(
    candidates: ComponentCandidate[],
    campus: 'sa' | 'sbc'
  ): ComponentCandidate[] {
    const filtered: ComponentCandidate[] = [];

    for (const candidate of candidates) {
      if (candidate.campus === campus) {
        filtered.push(candidate);
      }
    }

    return filtered;
  }

  private filterByTeacher(
    candidates: ComponentCandidate[],
    teacherIds: string[]
  ): ComponentCandidate[] {
    const wanted = new Set(teacherIds);
    const filtered: ComponentCandidate[] = [];

    for (const candidate of candidates) {
      const teoriaId = candidate.teoria?.toString();
      const praticaId = candidate.pratica?.toString();
      const matchesTeoria = teoriaId !== undefined && wanted.has(teoriaId);
      const matchesPratica = praticaId !== undefined && wanted.has(praticaId);

      if (matchesTeoria || matchesPratica) {
        filtered.push(candidate);
      }
    }

    return filtered;
  }

  private async filterByRequesterRa(
    candidates: ComponentCandidate[],
    requestingRa: number
  ): Promise<ComponentCandidate[]> {
    const candidateIds: string[] = [];
    for (const candidate of candidates) {
      candidateIds.push(candidate._id.toString());
    }

    const matchedIds =
      await this.componentsRepository.findManyIdsByEnrolledStudent(
        candidateIds,
        requestingRa
      );

    if (matchedIds.length === 0 || matchedIds.length >= candidates.length) {
      return candidates;
    }

    const wanted = new Set(matchedIds);
    const filtered: ComponentCandidate[] = [];

    for (const candidate of candidates) {
      if (wanted.has(candidate._id.toString())) {
        filtered.push(candidate);
      }
    }

    return filtered;
  }

  private describeMultiTurmaMatch(
    candidates: ComponentCandidate[],
    courseName: string
  ): ComponentSummary[] | null {
    if (candidates.length < 2) {
      return null;
    }

    const summaries: ComponentSummary[] = [];
    const turmaKeys = new Set<string>();

    for (const candidate of candidates) {
      if (
        !this.signals.isComponentMentionedInCourse(courseName, candidate)
      ) {
        return null;
      }

      const turnoLetter = candidate.turno === 'noturno' ? 'n' : 'd';
      const turmaKey = `${turnoLetter}${candidate.turma}`;
      if (turmaKeys.has(turmaKey)) {
        return null;
      }
      turmaKeys.add(turmaKey);
      summaries.push(
        this.toComponentSummary(candidate)
      );
    }

    return summaries;
  }

  private async recordOutcome(
    course: MoodleCourseFacts,
    signals: CourseSignals,
    outcome: MatchOutcome,
    season: string | null,
    teacherIds: string[],
    startedAt: number
  ) {
    let strategy: MatchStrategy | null = null;
    let confidence: MatchConfidence | null = null;
    let reason: string | null = null;
    const components: Types.ObjectId[] = [];
    const candidates: Types.ObjectId[] = [];

    if (outcome.status === 'matched') {
      const {
        strategy: matchedStrategy,
        confidence: matchedConfidence,
        components: matchedComponents,
      } = outcome;
      strategy = matchedStrategy;
      confidence = matchedConfidence;
      for (const component of matchedComponents) {
        components.push(new Types.ObjectId(component.id));
      }
    } else if (outcome.status === 'ambiguous') {
      const { strategy: ambiguousStrategy, candidates: ambiguousCandidates } =
        outcome;
      strategy = ambiguousStrategy;
      reason = 'multiple-candidates';
      for (const candidate of ambiguousCandidates) {
        candidates.push(new Types.ObjectId(candidate.id));
      }
    } else {
      const { reason: outcomeReason } = outcome;
      reason = outcomeReason;
    }

    await this.matchesRepository.upsertMatch({
      candidates,
      components,
      confidence,
      courseName: course.fullname,
      moodleCourseId: course.id,
      reason,
      season: season ?? UNKNOWN_SEASON,
      status: outcome.status,
      strategy,
    });

    if (outcome.status === 'matched') {
      await this.componentsRepository.setMoodleCourseIdForMany(
        components.map((componentId) => componentId.toString()),
        course.id
      );
    }

    const componentIds: string[] = [];
    for (const componentId of components) {
      componentIds.push(componentId.toString());
    }

    const candidateIds: string[] = [];
    for (const candidateId of candidates) {
      candidateIds.push(candidateId.toString());
    }

    const logPayload = {
      candidateIds,
      codigoCandidates: signals.codigoCandidates,
      componentIds,
      courseId: course.id,
      courseName: course.fullname,
      elapsedMs: Date.now() - startedAt,
      event: 'moodle_course_match',
      keywords: signals.keywords,
      matchStatus: outcome.status,
      reason,
      season,
      strategy,
      teacherIds,
      ufCodTurmaTokens: signals.ufCodTurmaTokens,
    };

    if (outcome.status === 'ambiguous' || outcome.status === 'unmatched') {
      this.logger.warn(logPayload, 'Moodle course matching finished');
      return;
    }

    this.logger.info(logPayload, 'Moodle course matching finished');
  }
}
