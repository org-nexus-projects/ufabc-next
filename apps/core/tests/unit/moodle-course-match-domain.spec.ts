import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MoodleCourseMatchDomain } from '../../src/domain/moodle-course-match-domain.js';
import type { StoredMatch } from '../../src/domain/moodle-course-match-domain.js';
import { MoodleCourseSignals } from '../../src/domain/moodle-course-signals-domain.js';
import { SubjectAliasDomain } from '../../src/domain/subject-alias-domain.js';

const signals = new MoodleCourseSignals();
const subjectAlias = new SubjectAliasDomain();
import { findTeacher } from '../../src/models/Teacher.js';
import type { ComponentCandidate } from '../../src/repositories/components-repository.js';

vi.mock('../../src/models/Teacher.js', () => ({ findTeacher: vi.fn() }));

function buildCandidate(
  overrides: Partial<ComponentCandidate> = {}
): ComponentCandidate {
  return {
    _id: new Types.ObjectId(),
    campus: 'sa',
    codigo: 'BCN0404-15',
    disciplina: 'geometria analítica',
    pratica: null,
    season: '2026:3',
    teoria: null,
    turma: 'A1',
    turno: 'diurno',
    uf_cod_turma: 'DA1BCN0404-15SA',
    ...overrides,
  };
}

function buildRepositories() {
  const componentsRepository = {
    findManyByCodigoPrefixes: vi.fn(
      (): Promise<ComponentCandidate[]> => Promise.resolve([])
    ),
    findManyByDisciplinaKeywords: vi.fn(
      (): Promise<ComponentCandidate[]> => Promise.resolve([])
    ),
    findManyByIds: vi.fn(
      (): Promise<ComponentCandidate[]> => Promise.resolve([])
    ),
    findManyBySubjectIds: vi.fn(
      (): Promise<ComponentCandidate[]> => Promise.resolve([])
    ),
    findManyByUfCodTurma: vi.fn(
      (): Promise<ComponentCandidate[]> => Promise.resolve([])
    ),
    findManyIdsByEnrolledStudent: vi.fn(
      (): Promise<string[]> => Promise.resolve([])
    ),
    setMoodleCourseIdForMany: vi.fn((): Promise<void> => Promise.resolve()),
  };
  const matchesRepository = {
    findByCourseAndSeason: vi.fn(
      (): Promise<StoredMatch | null> => Promise.resolve(null)
    ),
    upsertMatch: vi.fn((): Promise<unknown> => Promise.resolve(null)),
  };
  const subjectsRepository = {
    findAliasIndex: vi.fn(() => Promise.resolve([])),
  };

  return { componentsRepository, matchesRepository, subjectsRepository };
}

function buildDomain(repositories: ReturnType<typeof buildRepositories>) {
  return new MoodleCourseMatchDomain({
    ...repositories,
    signals,
    subjectAliasDomain: subjectAlias,
  });
}

describe('course signals', () => {
  const seasonCases: Array<[string, { year: number; quad: number } | null]> = [
    ['FENÔMENOS MECÂNICOS - 2026.3', { quad: 3, year: 2026 }],
    ['GA 2026.Q3 - Vladimir Perchine', { quad: 3, year: 2026 }],
    ['FVV 26.Q1 - Turma DA4 (Prof. Ulisses)', { quad: 1, year: 2026 }],
    ['IPE 3Q26 - Prof. Ricardo Taniwaki', { quad: 3, year: 2026 }],
    ['Q-ZERO 2026', null],
    ['Computação Gráfica', null],
  ];

  for (const [fullname, expected] of seasonCases) {
    it(`derives the season of "${fullname}"`, () => {
      expect(signals.deriveSeason({ fullname })).toEqual(expected);
    });
  }

  it('falls back to the startdate when the name has no season', () => {
    const startdate = Math.floor(Date.parse('2026-03-10') / 1000);

    expect(
      signals.deriveSeason({ fullname: 'Computação Gráfica', startdate })
    ).toEqual({ quad: 1, year: 2026 });
  });

  it('prefers the name over a stale startdate', () => {
    const startdate = Math.floor(Date.parse('2026-09-10') / 1000);

    expect(
      signals.deriveSeason({ fullname: 'Fenômenos Térmicos - 2026.1', startdate })
    ).toEqual({ quad: 1, year: 2026 });
  });

  it('extracts the full turma token', () => {
    expect(
      signals.extractUfCodTurmaTokens(
        'DA1MCCC008-23SA - Inteligência Artificial - 2026.Q3'
      )
    ).toEqual(['DA1MCCC008-23SA']);
  });

  it('extracts a token written with the T prefix', () => {
    expect(
      signals.extractUfCodTurmaTokens('TNB1ESTI007-17SA – Comunicação Digital')
    ).toEqual(['NB1ESTI007-17SA']);
  });

  it('extracts every token of a multi-turma name', () => {
    expect(
      signals.extractUfCodTurmaTokens(
        'NA1BCN0402-15SB - NB1BCN0402-15SB - BCN0402-15 - FUNÇÕES DE UMA VARIÁVEL'
      )
    ).toEqual(['NA1BCN0402-15SB', 'NB1BCN0402-15SB']);
  });

  it('returns no token when the name only has the discipline code', () => {
    expect(signals.extractUfCodTurmaTokens('BCJ0203 - 2026.2')).toEqual([]);
  });

  it('strips the curriculum suffix from the code', () => {
    expect(signals.extractCodigoCandidates('MCTA001-24')).toEqual(['MCTA001']);
    expect(
      signals.extractCodigoCandidates('BHQ0001-15SB - Identidade e Cultural')
    ).toEqual(['BHQ0001']);
  });

  it('extracts a bare code', () => {
    expect(
      signals.extractCodigoCandidates('BCJ0203 - 2026.2 - Turmas DA4, DA5 e DA6 - SA')
    ).toEqual(['BCJ0203']);
  });

  it('does not invent codes from words with digits', () => {
    expect(signals.extractCodigoCandidates('Q-ZERO 2026')).toEqual([]);
    expect(signals.extractCodigoCandidates('Fenômenos Mecânicos 2026.3')).toEqual([]);
  });

  it('drops the teacher name, the turma and the season from keywords', () => {
    expect(
      signals.extractDisciplineKeywords(
        'Turma NA1 - Algoritmos em Grafos - Alexandre Noma - 2026.Q3',
        ['Alexandre Noma']
      )
    ).toEqual(['algoritmos', 'grafos']);
  });

  it('decodes entities and splits letter/digit boundaries', () => {
    expect(
      signals.extractDisciplineKeywords('Compiladores&amp;Interpretadores')
    ).toEqual(['compiladores', 'interpretadores']);
    expect(signals.extractDisciplineKeywords('Biofísica2026')).toEqual(['biofísica']);
  });

  it('returns no keyword when only short tokens are left', () => {
    expect(
      signals.extractDisciplineKeywords('GA 2026.Q3 - Vladimir Perchine', [
        'Vladimir Perchine',
      ])
    ).toEqual([]);
  });

  it('keeps the short discipline nickname as an alias token', () => {
    expect(
      signals.extractAliasTokens('GA 2026.Q3 - Vladimir Perchine', [
        'Vladimir Perchine',
      ])
    ).toEqual(['ga']);
  });

  it('keeps a three letter nickname and drops the teacher', () => {
    expect(
      signals.extractAliasTokens('FVV 26.Q1 - Turma DA4 (Prof. Ulisses)', ['Ulisses'])
    ).toEqual(['fvv']);
  });

  it('reads the turno words', () => {
    expect(signals.extractTurno('Cálculo - Noturno')).toBe('noturno');
    expect(signals.extractTurno('Cálculo - Diurno')).toBe('diurno');
    expect(signals.extractTurno('Cálculo - Matutino')).toBe('diurno');
    expect(signals.extractTurno('Cálculo')).toBeNull();
  });

  it('reads the campus words', () => {
    expect(signals.extractCampus('Santo André')).toBe('sa');
    expect(signals.extractCampus('São Bernardo')).toBe('sbc');
    expect(signals.extractCampus('Ciência dos Materiais - SA')).toBe('sa');
    expect(signals.extractCampus('Ciência dos Materiais')).toBeNull();
  });

  it('recognizes the turma token with the turno letter', () => {
    expect(
      signals.isComponentMentionedInCourse('BCJ0203 - Turmas DA4, DA5 e DA6', {
        turma: 'A4',
        turno: 'diurno',
      })
    ).toBe(true);
  });

  it('does not match another turma', () => {
    expect(
      signals.isComponentMentionedInCourse('BCJ0203 - Turmas DA4, DA5 e DA6', {
        turma: 'A1',
        turno: 'diurno',
      })
    ).toBe(false);
  });

  it('recognizes "Turma NA1"', () => {
    expect(
      signals.isComponentMentionedInCourse('Turma NA1 - Algoritmos em Grafos', {
        turma: 'A1',
        turno: 'noturno',
      })
    ).toBe(true);
  });

  it('combines every signal of a course name', () => {
    const derived = signals.deriveSignals(
      {
        fullname: 'DA1MCCC008-23SA - Inteligência Artificial - 2026.Q3',
        viewurl: 'https://moodle.ufabc.edu.br/course/view.php?id=1',
      },
      []
    );

    expect(derived.season).toEqual({ quad: 3, year: 2026 });
    expect(derived.ufCodTurmaTokens).toEqual(['DA1MCCC008-23SA']);
    expect(derived.codigoCandidates).toEqual(['MCCC008']);
    expect(derived.turno).toBeNull();
    expect(derived.campus).toBeNull();
  });

  const initialsCases: Array<[string, string | null]> = [
    ['Geometria Analítica', 'GA'],
    ['Introdução à Probabilidade e Estatística', 'IPE'],
    ['Funções de Uma Variável', 'FUV'],
    ['Ciência dos Materiais', 'CM'],
    ['Cálculo', null],
    ['', null],
  ];

  for (const [name, expected] of initialsCases) {
    it(`computes the initials of "${name}"`, () => {
      expect(subjectAlias.computeInitials(name)).toBe(expected);
    });
  }
});

describe('MoodleCourseMatchDomain.match', () => {
  beforeEach(() => {
    subjectAlias.clearCache();
    vi.mocked(findTeacher).mockReset();
    vi.mocked(findTeacher).mockResolvedValue(null);
  });

  it('fails without a season and does not query components', async () => {
    const repositories = buildRepositories();
    const domain = buildDomain(repositories);

    const outcome = await domain.match({
      fullname: 'Curso sem season',
      id: 1,
      viewurl: 'https://moodle.ufabc.edu.br/course/view.php?id=1',
    });

    expect(outcome).toEqual({
      reason: 'season-not-found',
      status: 'unmatched',
    });
    expect(
      repositories.componentsRepository.findManyByUfCodTurma
    ).not.toHaveBeenCalled();
    expect(repositories.matchesRepository.upsertMatch).toHaveBeenCalledWith(
      expect.objectContaining({ season: 'unknown', status: 'unmatched' })
    );
  });

  it('reuses a persisted match for the same season', async () => {
    const repositories = buildRepositories();
    const component = buildCandidate();
    repositories.matchesRepository.findByCourseAndSeason.mockResolvedValue({
      components: [component._id],
      status: 'matched',
    });
    repositories.componentsRepository.findManyByIds.mockResolvedValue([
      component,
    ]);
    const domain = buildDomain(repositories);

    const outcome = await domain.match({
      fullname: 'Geometria Analítica - 2026.3',
      id: 7,
      viewurl: 'https://moodle.ufabc.edu.br/course/view.php?id=7',
    });

    expect(outcome.status).toBe('matched');
    if (outcome.status !== 'matched') {
      throw new Error('expected a match');
    }
    expect(outcome.strategy).toBe('cache');
    expect(
      repositories.componentsRepository.findManyByUfCodTurma
    ).not.toHaveBeenCalled();
  });

  it('matches a single component by the uf_cod_turma token', async () => {
    const repositories = buildRepositories();
    const component = buildCandidate({
      codigo: 'MCCC008-23',
      turma: 'A1',
      uf_cod_turma: 'DA1MCCC008-23SA',
    });
    repositories.componentsRepository.findManyByUfCodTurma.mockResolvedValue([
      component,
    ]);
    const domain = buildDomain(repositories);

    const outcome = await domain.match({
      fullname: 'DA1MCCC008-23SA - Inteligência Artificial - 2026.Q3',
      id: 2,
      viewurl: 'https://moodle.ufabc.edu.br/course/view.php?id=2',
    });

    expect(outcome.status).toBe('matched');
    if (outcome.status !== 'matched') {
      throw new Error('expected a match');
    }
    expect(outcome.strategy).toBe('uf_cod_turma');
    expect(outcome.confidence).toBe('exact');
    expect(outcome.components[0].id).toBe(component._id.toString());
    expect(
      repositories.componentsRepository.findManyByUfCodTurma
    ).toHaveBeenCalledWith(['DA1MCCC008-23SA'], '2026:3');
    expect(
      repositories.componentsRepository.setMoodleCourseIdForMany
    ).toHaveBeenCalledWith([component._id.toString()], 2);
  });

  it('is ambiguous when a code matches several turmas without evidence', async () => {
    const repositories = buildRepositories();
    repositories.componentsRepository.findManyByCodigoPrefixes.mockResolvedValue(
      [
        buildCandidate({ codigo: 'BCJ0203-15', turma: 'A4' }),
        buildCandidate({ codigo: 'BCJ0203-15', turma: 'A5' }),
      ]
    );
    const domain = buildDomain(repositories);

    const outcome = await domain.match({
      fullname: 'BCJ0203 - 2026.2 - Fenômenos Térmicos',
      id: 3,
      viewurl: 'https://moodle.ufabc.edu.br/course/view.php?id=3',
    });

    expect(outcome.status).toBe('ambiguous');
    if (outcome.status !== 'ambiguous') {
      throw new Error('expected ambiguity');
    }
    expect(outcome.candidates).toHaveLength(2);
    expect(outcome.strategy).toBe('codigo');
    expect(repositories.matchesRepository.upsertMatch).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'multiple-candidates',
        status: 'ambiguous',
      })
    );
  });

  it('recognizes a shell that enumerates its turmas', async () => {
    const repositories = buildRepositories();
    repositories.componentsRepository.findManyByCodigoPrefixes.mockResolvedValue(
      [
        buildCandidate({
          codigo: 'BCJ0203-15',
          turma: 'A4',
          uf_cod_turma: 'DA4BCJ0203-15SA',
        }),
        buildCandidate({
          codigo: 'BCJ0203-15',
          turma: 'A5',
          uf_cod_turma: 'DA5BCJ0203-15SA',
        }),
        buildCandidate({
          codigo: 'BCJ0203-15',
          turma: 'A6',
          uf_cod_turma: 'DA6BCJ0203-15SA',
        }),
      ]
    );
    const domain = buildDomain(repositories);

    const outcome = await domain.match({
      fullname: 'BCJ0203 - 2026.2 - Turmas DA4, DA5 e DA6 - SA',
      id: 4,
      viewurl: 'https://moodle.ufabc.edu.br/course/view.php?id=4',
    });

    expect(outcome.status).toBe('matched');
    if (outcome.status !== 'matched') {
      throw new Error('expected a match');
    }
    expect(outcome.components).toHaveLength(3);
    expect(outcome.strategy).toBe('codigo');
  });

  it('lets the teacher pick one component among the subject turmas', async () => {
    const repositories = buildRepositories();
    const teacherId = new Types.ObjectId();
    const subjectId = new Types.ObjectId();
    vi.mocked(findTeacher).mockResolvedValue(teacherId);
    repositories.subjectsRepository.findAliasIndex.mockResolvedValue([
      { _id: subjectId, alias: [], name: 'geometria analítica' },
    ]);
    const chosen = buildCandidate({
      teoria: teacherId,
      turma: 'B2',
      turno: 'noturno',
      uf_cod_turma: 'NB2BCN0404-15SA',
    });
    repositories.componentsRepository.findManyBySubjectIds.mockResolvedValue([
      buildCandidate({
        turma: 'A2',
        turno: 'noturno',
        uf_cod_turma: 'NA2BCN0404-15SA',
      }),
      chosen,
    ]);
    const domain = buildDomain(repositories);

    const outcome = await domain.match(
      {
        fullname: 'GA 2026.Q3 - Vladimir Perchine',
        id: 5,
        viewurl: 'https://moodle.ufabc.edu.br/course/view.php?id=5',
      },
      { teacherNames: ['Vladimir Perchine'] }
    );

    expect(outcome.status).toBe('matched');
    if (outcome.status !== 'matched') {
      throw new Error('expected a match');
    }
    expect(outcome.strategy).toBe('subject');
    expect(outcome.components[0].id).toBe(chosen._id.toString());
    expect(findTeacher).toHaveBeenCalledWith('Vladimir Perchine', {
      createIfMissing: false,
    });
  });

  it('uses the requester RA only to narrow, never to force', async () => {
    const repositories = buildRepositories();
    const subjectId = new Types.ObjectId();
    repositories.subjectsRepository.findAliasIndex.mockResolvedValue([
      { _id: subjectId, alias: [], name: 'geometria analítica' },
    ]);
    const first = buildCandidate({ turma: 'A1' });
    const second = buildCandidate({
      turma: 'A2',
      uf_cod_turma: 'NA2BCN0404-15SA',
    });
    repositories.componentsRepository.findManyBySubjectIds.mockResolvedValue([
      first,
      second,
    ]);
    repositories.componentsRepository.findManyIdsByEnrolledStudent.mockResolvedValue(
      [second._id.toString()]
    );
    const domain = buildDomain(repositories);

    const outcome = await domain.match(
      {
        fullname: 'GA 2026.Q3',
        id: 6,
        viewurl: 'https://moodle.ufabc.edu.br/course/view.php?id=6',
      },
      { requestingRa: 112_019 }
    );

    expect(outcome.status).toBe('matched');
    if (outcome.status !== 'matched') {
      throw new Error('expected a match');
    }
    expect(outcome.components[0].id).toBe(second._id.toString());
    expect(
      repositories.componentsRepository.findManyIdsByEnrolledStudent
    ).toHaveBeenCalledWith(
      [first._id.toString(), second._id.toString()],
      112_019
    );
  });

  it('classifies a course without any discipline signal as not a discipline', async () => {
    const repositories = buildRepositories();
    const domain = buildDomain(repositories);

    const outcome = await domain.match({
      fullname: 'Q-ZERO 2026.3',
      id: 8,
      viewurl: 'https://moodle.ufabc.edu.br/course/view.php?id=8',
    });

    expect(outcome.status).toBe('not_a_discipline');
    if (outcome.status !== 'not_a_discipline') {
      throw new Error('expected not a discipline');
    }
    expect(outcome.reason).toBe('no-discipline-signals');
  });

  it('reports unmatched when a known code has no component in the season', async () => {
    const repositories = buildRepositories();
    const domain = buildDomain(repositories);

    const outcome = await domain.match({
      fullname: 'BCJ0203 - 2026.2',
      id: 9,
      viewurl: 'https://moodle.ufabc.edu.br/course/view.php?id=9',
    });

    expect(outcome).toEqual({ reason: 'no-candidates', status: 'unmatched' });
  });
});
