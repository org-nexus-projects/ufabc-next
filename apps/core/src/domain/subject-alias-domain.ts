import type { Types } from 'mongoose';

import type {
  SubjectAliasRow,
  SubjectsLookup,
} from '@/repositories/subjects-repository.js';

const CACHE_TTL_MS = 60 * 60 * 1000;
const MIN_ALIAS_LENGTH = 2;
const MAX_ALIAS_LENGTH = 6;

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

type AliasCache = {
  builtAt: number;
  byAlias: Map<string, Types.ObjectId[]>;
};

export class SubjectAliasDomain {
  private cache: AliasCache | null = null;

  normalize(value: string): string {
    return value
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036F]/gu, '')
      .replaceAll(/\s+/gu, ' ')
      .trim();
  }

  computeInitials(name: string): string | null {
    const normalized = this.normalize(name);
    let initials = '';
    let wordCount = 0;

    for (const word of normalized.split(/[^\p{L}\p{N}]+/u)) {
      if (word === '') {
        continue;
      }
      if (NAME_PARTICLES.has(word)) {
        continue;
      }
      wordCount += 1;
      initials += word.slice(0, 1).toUpperCase();
    }

    if (wordCount < 2) {
      return null;
    }
    if (
      initials.length < MIN_ALIAS_LENGTH ||
      initials.length > MAX_ALIAS_LENGTH
    ) {
      return null;
    }

    return initials;
  }

  clearCache() {
    this.cache = null;
  }

  async resolveSubjectIds(
    tokens: string[],
    repository: SubjectsLookup
  ): Promise<Types.ObjectId[]> {
    if (tokens.length === 0) {
      return [];
    }

    const byAlias = await this.getIndex(repository);
    const subjectIds: Types.ObjectId[] = [];
    const seen = new Set<string>();

    for (const token of tokens) {
      const normalized = this.normalize(token).toUpperCase();
      const matches = byAlias.get(normalized);
      if (!matches) {
        continue;
      }
      for (const subjectId of matches) {
        const key = subjectId.toString();
        if (!seen.has(key)) {
          seen.add(key);
          subjectIds.push(subjectId);
        }
      }
    }

    return subjectIds;
  }

  private async getIndex(
    repository: SubjectsLookup
  ): Promise<Map<string, Types.ObjectId[]>> {
    const cache = this.cache;
    if (cache && Date.now() - cache.builtAt < CACHE_TTL_MS) {
      return cache.byAlias;
    }

    const rows = await repository.findAliasIndex();
    const byAlias = this.buildIndex(rows);
    this.cache = { builtAt: Date.now(), byAlias };
    return byAlias;
  }

  private buildIndex(
    rows: SubjectAliasRow[]
  ): Map<string, Types.ObjectId[]> {
    const byAlias = new Map<string, Types.ObjectId[]>();

    for (const row of rows) {
      const aliases: string[] = [];

      for (const storedAlias of row.alias) {
        aliases.push(storedAlias);
      }

      const initials = this.computeInitials(row.name);
      if (initials !== null) {
        aliases.push(initials);
      }

      for (const alias of aliases) {
        const key = this.normalize(alias).toUpperCase();
        if (key.length < MIN_ALIAS_LENGTH) {
          continue;
        }
        const bucket = byAlias.get(key);
        if (bucket) {
          if (!bucket.some((id) => id.equals(row._id))) {
            bucket.push(row._id);
          }
        } else {
          byAlias.set(key, [row._id]);
        }
      }
    }

    return byAlias;
  }
}
