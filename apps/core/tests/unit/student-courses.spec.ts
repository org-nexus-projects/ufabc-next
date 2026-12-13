import { describe, expect, it } from 'vitest';

import type { StudentCourseEntry } from '../../src/connectors/ufabc-parser.js';
import { StudentCourseEntryService } from '../../src/routes/courseStats/service.js';

const bctCourse: StudentCourseEntry = {
  campus: 'sa',
  course: 'Bacharelado em Ciência e Tecnologia',
  curriculumKey: '11111111-1111-4111-8111-111111111111',
  entryPeriod: '2022.2',
  modality: 'in_person',
  season: '2026:3',
  shift: 'night',
  studentCourseKey: '22222222-2222-4222-8222-222222222222',
  studentHistoryKey: '33333333-3333-4333-8333-333333333333',
};

const bccCourse: StudentCourseEntry = {
  campus: 'sa',
  course: 'Bacharelado em Ciência da Computação',
  curriculumKey: '44444444-4444-4444-8444-444444444444',
  entryPeriod: '2024.2',
  modality: 'in_person',
  season: '2026:3',
  shift: 'night',
  studentCourseKey: '55555555-5555-4555-8555-555555555555',
  studentHistoryKey: null,
};

const bctHistory = {
  coefficients: {
    '2025': {
      '3': { ca_acumulado: 3, cp_acumulado: 0.5, cr_acumulado: 2.9 },
    },
    '2026': {
      '1': { ca_acumulado: 3.1, cp_acumulado: 0.6, cr_acumulado: 3 },
    },
  },
  curso: 'bacharelado em ciência e tecnologia',
  grade: 'sa',
};

describe('StudentCourseEntryService', () => {
  it('returns one entry per vínculo with the coefficients of that course', () => {
    const courses = new StudentCourseEntryService().listEntries({
      courses: [bctCourse, bccCourse],
      histories: [bctHistory],
    });

    expect(courses).toHaveLength(2);
    expect(courses[0]).toMatchObject({
      campus: 'sa',
      coefficients: { ca: 3.1, cp: 0.6, cr: 3, season: '2026:1' },
      course: 'Bacharelado em Ciência e Tecnologia',
      entryPeriod: '2022.2',
      shift: 'night',
      studentCourseKey: bctCourse.studentCourseKey,
    });
    expect(courses[0].history.map((point) => point.season)).toEqual([
      '2025:3',
      '2026:1',
    ]);
  });

  it('keeps a vínculo whose document was not collected yet', () => {
    const courses = new StudentCourseEntryService().listEntries({
      courses: [bccCourse],
      histories: [bctHistory],
    });

    expect(courses).toHaveLength(1);
    expect(courses[0]).toMatchObject({
      coefficients: null,
      course: 'Bacharelado em Ciência da Computação',
      history: [],
      studentHistoryKey: null,
    });
  });

  it('falls back to the synced histories when the parser has no vínculo', () => {
    const courses = new StudentCourseEntryService().listEntries({
      courses: [],
      histories: [bctHistory],
    });

    expect(courses).toHaveLength(1);
    expect(courses[0]).toMatchObject({
      campus: 'sa',
      coefficients: { cr: 3 },
      course: 'bacharelado em ciência e tecnologia',
      entryPeriod: null,
      studentCourseKey: null,
    });
  });
});
