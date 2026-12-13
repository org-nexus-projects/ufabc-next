import { findArchiveQuarter, parseSeasonFromName } from '@next/utils';

import { DISCIPLINE_CODE_PATTERN } from '@/constants.js';

export type CourseSeason = {
  year: number;
  quad: 1 | 2 | 3;
};

export type CourseFacts = {
  fullname: string;
  shortname?: string;
  idnumber?: string;
  startdate?: number;
  viewurl?: string;
};

export type CourseSignals = {
  season: CourseSeason | null;
  ufCodTurmaTokens: string[];
  codigoCandidates: string[];
  aliasTokens: string[];
  keywords: string[];
  turno: 'diurno' | 'noturno' | null;
  campus: 'sa' | 'sbc' | null;
};

const MAX_KEYWORDS = 5;

const NOISE_KEYWORDS = new Set([
  'ano',
  'aula',
  'aulas',
  'diurno',
  'integral',
  'manha',
  'matutino',
  'moodle',
  'noite',
  'noturno',
  'prof',
  'profa',
  'professor',
  'professora',
  'quadrimestre',
  'semestre',
  'turma',
  'turmas',
  'vespertino',
]);

const NAME_PARTICLES = new Set([
  'a',
  'as',
  'com',
  'da',
  'das',
  'de',
  'do',
  'dos',
  'e',
  'em',
  'o',
  'os',
  'para',
  'por',
]);

const GLOBAL_CODE_PATTERN = new RegExp(DISCIPLINE_CODE_PATTERN.source, 'gu');

const UF_COD_TURMA_PATTERN =
  /\b(?:T)?([DN])([A-Z]{1,2}\d?)([A-Z]{2,}\d{3,})-(\d{1,2})(SB|SA)\b/gu;

type TurmaBearingComponent = {
  turma: string;
  turno: string;
};

export class MoodleCourseSignals {
  deriveSeason(course: CourseFacts): CourseSeason | null {
    const fromFullname = this.normalizeSeason(
      parseSeasonFromName(course.fullname)
    );
    if (fromFullname) {
      return fromFullname;
    }

    if (course.shortname !== undefined && course.shortname !== '') {
      const fromShortname = this.normalizeSeason(
        parseSeasonFromName(course.shortname)
      );
      if (fromShortname) {
        return fromShortname;
      }
    }

    if (course.startdate !== undefined) {
      const archiveQuarter = findArchiveQuarter(
        new Date(course.startdate * 1000)
      );
      return this.normalizeSeason(archiveQuarter);
    }

    return null;
  }

  extractUfCodTurmaTokens(text: string): string[] {
    const tokens: string[] = [];

    for (const match of text.matchAll(UF_COD_TURMA_PATTERN)) {
      const token = `${match[1]}${match[2]}${match[3]}-${match[4]}${match[5]}`;
      tokens.push(token);
    }

    return [...new Set(tokens)];
  }

  extractCodigoCandidates(text: string): string[] {
    const codes: string[] = [];

    for (const match of text.matchAll(GLOBAL_CODE_PATTERN)) {
      const [withoutSuffix] = match[0].split('-');
      codes.push(withoutSuffix);
    }

    return [...new Set(codes)];
  }

  extractDisciplineKeywords(
    text: string,
    teacherNames: string[] = []
  ): string[] {
    const teacherWords = this.collectTeacherWords(teacherNames);
    const keywords: string[] = [];

    for (const word of this.normalizeWords(text)) {
      if (word.length <= 3) {
        continue;
      }
      if (/\d/u.test(word)) {
        continue;
      }
      if (NOISE_KEYWORDS.has(word)) {
        continue;
      }
      if (teacherWords.has(word)) {
        continue;
      }
      keywords.push(word);
    }

    return keywords.slice(0, MAX_KEYWORDS);
  }

  extractAliasTokens(
    text: string,
    teacherNames: string[] = []
  ): string[] {
    const teacherWords = this.collectTeacherWords(teacherNames);
    const tokens: string[] = [];

    for (const word of this.normalizeWords(text)) {
      if (word.length < 2 || word.length > 20) {
        continue;
      }
      if (/\d/u.test(word)) {
        continue;
      }
      if (NOISE_KEYWORDS.has(word)) {
        continue;
      }
      if (NAME_PARTICLES.has(word)) {
        continue;
      }
      if (teacherWords.has(word)) {
        continue;
      }
      tokens.push(word);
    }

    return [...new Set(tokens)];
  }

  extractTurno(text: string): 'diurno' | 'noturno' | null {
    const normalized = text.toLowerCase();

    if (/noturno|noite/u.test(normalized)) {
      return 'noturno';
    }
    if (/diurno|matutino|vespertino|manh[ãa]/u.test(normalized)) {
      return 'diurno';
    }

    return null;
  }

  extractCampus(text: string): 'sa' | 'sbc' | null {
    const normalized = text.toLowerCase();

    if (/\bsbc\b|s[ãa]o bernardo/u.test(normalized)) {
      return 'sbc';
    }
    if (/\bsa\b|santo andr[ée]/u.test(normalized)) {
      return 'sa';
    }
    if (/\bsb\b/u.test(normalized)) {
      return 'sbc';
    }

    return null;
  }

  deriveSignals(
    course: CourseFacts,
    teacherNames: string[] = []
  ): CourseSignals {
    const fullname = course.fullname;
    const shortname = course.shortname ?? '';
    const idnumber = course.idnumber ?? '';
    const everything = `${fullname} ${shortname} ${idnumber}`.trim();

    return {
      aliasTokens: this.extractAliasTokens(
        fullname,
        teacherNames
      ),
      campus: this.extractCampus(fullname),
      codigoCandidates:
        this.extractCodigoCandidates(everything),
      keywords: this.extractDisciplineKeywords(
        fullname,
        teacherNames
      ),
      season: this.deriveSeason(course),
      turno: this.extractTurno(fullname),
      ufCodTurmaTokens:
        this.extractUfCodTurmaTokens(everything),
    };
  }

  isComponentMentionedInCourse(
    courseText: string,
    component: TurmaBearingComponent
  ): boolean {
    const normalizedText = ` ${this.normalizeMatchingTokens(courseText).join(' ')} `;
    const { turma: rawTurma, turno } = component;
    const turma = rawTurma.toLowerCase();
    const turnoLetter = turno === 'noturno' ? 'n' : 'd';
    const keys = [turma, `${turnoLetter}${turma}`];

    for (const key of keys) {
      if (normalizedText.includes(` ${key} `)) {
        return true;
      }
    }

    return false;
  }

  private normalizeSeason(
    value: { year: number; quad: number } | null
  ): CourseSeason | null {
    if (!value) {
      return null;
    }

    if (value.quad !== 1 && value.quad !== 2 && value.quad !== 3) {
      return null;
    }

    return { quad: value.quad, year: value.year };
  }

  private normalizeWords(text: string): string[] {
    const withoutEntities = text.replaceAll(/&[a-z]+;|&#\d+;/gu, ' ');
    const withSplitBoundaries = withoutEntities
      .replaceAll(/(\p{L})(\d)/gu, '$1 $2')
      .replaceAll(/(\d)(\p{L})/gu, '$1 $2');

    const words: string[] = [];
    for (const word of withSplitBoundaries.split(/[^\p{L}\p{N}]+/u)) {
      if (word !== '') {
        words.push(word.toLowerCase());
      }
    }
    return words;
  }

  private normalizeMatchingTokens(text: string): string[] {
    const words: string[] = [];

    for (const word of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
      if (word !== '') {
        words.push(word);
      }
    }

    return words;
  }

  private collectTeacherWords(teacherNames: string[]): Set<string> {
    const teacherWords = new Set<string>();

    for (const teacherName of teacherNames) {
      for (const word of this.normalizeWords(teacherName)) {
        if (word.length > 2) {
          teacherWords.add(word);
        }
      }
    }

    return teacherWords;
  }
}
