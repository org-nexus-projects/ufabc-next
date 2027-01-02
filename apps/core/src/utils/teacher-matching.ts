import {
  TEACHER_CACHE_MAX_SIZE,
  TEACHER_FUZZY_MATCH_MAX_DISTANCE,
  TEACHER_NAME_PARTICLES,
} from '@/constants.js';
import type { TeacherDocument } from '@/models/Teacher.js';

export function normalizeName(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSignificantWords(name: string) {
  const significantWords: string[] = [];
  const nameWithoutHyphens = normalizeName(name).replace(/[-_]/gu, ' ');
  for (const word of nameWithoutHyphens.split(/\s+/u)) {
    if (!TEACHER_NAME_PARTICLES.includes(word)) {
      significantWords.push(word);
    }
  }
  return significantWords;
}

function levenshteinDistance(a: string, b: string): number {
  const matrix: number[][] = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }

  return matrix[b.length][a.length];
}

export function findBestLevenshteinMatch(
  name: string,
  candidates: TeacherDocument[],
  threshold = TEACHER_FUZZY_MATCH_MAX_DISTANCE
): TeacherDocument | null {
  const searchedWords = getSignificantWords(name);
  let bestMatch: TeacherDocument | null = null;
  let bestDistance = Infinity;

  for (const teacher of candidates) {
    const knownNames = [teacher.name, ...teacher.alias];
    for (const knownName of knownNames) {
      const knownWords = getSignificantWords(knownName);
      if (knownWords.length !== searchedWords.length) {
        continue;
      }
      const distance = levenshteinDistance(
        searchedWords.join(' '),
        knownWords.join(' ')
      );
      if (distance <= threshold && distance < bestDistance) {
        bestDistance = distance;
        bestMatch = teacher;
      }
    }
  }

  return bestMatch;
}

export function setTeacherCacheEntry<Value>(
  cache: Map<string, Value>,
  key: string,
  value: Value,
  maxSize = TEACHER_CACHE_MAX_SIZE
) {
  if (cache.size >= maxSize && !cache.has(key)) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, value);
}
