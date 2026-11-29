import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ArchiveEngine } from '../../src/services/archive-engine.js';

const mocks = vi.hoisted(() => ({
  findFreshForComponent: vi.fn(),
  getComponentContentsPage: vi.fn(),
  validatePdfLink: vi.fn(),
}));

vi.mock('../../src/connectors/moodle.js', () => ({
  MoodleConnector: vi.fn(() => ({
    getComponentContentsPage: mocks.getComponentContentsPage,
    validatePdfLink: mocks.validatePdfLink,
  })),
}));
vi.mock('../../src/repositories/component-archives-repository.js', () => ({
  ComponentArchivesRepository: vi.fn(() => ({
    findFreshForComponent: mocks.findFreshForComponent,
  })),
}));
vi.mock('../../src/repositories/components-repository.js', () => ({
  ComponentsRepository: vi.fn(() => ({})),
}));
vi.mock('../../src/models/Teacher.js', () => ({ findTeacher: vi.fn() }));

const PLAN_A = 'https://moodle.ufabc.edu.br/pluginfile.php/1/plan-a.pdf';
const PLAN_B = 'https://moodle.ufabc.edu.br/pluginfile.php/2/plan-b.pdf';
const COURSE_URL = 'https://moodle.ufabc.edu.br/course/view.php?id=101';

const PAGE = `
  <a href="${PLAN_A}">plan-a</a>
  <a href="${PLAN_B}">plan-b</a>
`;

function buildEngine() {
  return new ArchiveEngine({
    session: { sessKey: 'sess-key', sessionId: 'session-id' },
  });
}

describe('ArchiveEngine.extractFiles', () => {
  beforeEach(() => {
    mocks.findFreshForComponent.mockReset();
    mocks.getComponentContentsPage.mockReset();
    mocks.validatePdfLink.mockReset();
    mocks.getComponentContentsPage.mockResolvedValue(PAGE);
  });

  it('skips the moodle request for a stored link checked recently', async () => {
    mocks.findFreshForComponent.mockResolvedValue([
      { original_url: PLAN_A, source_url: PLAN_A },
    ]);
    mocks.validatePdfLink.mockResolvedValue({ finalUrl: PLAN_B, isPdf: true });

    const files = await buildEngine().extractFiles(
      COURSE_URL,
      101,
      'component'
    );

    expect(mocks.validatePdfLink).toHaveBeenCalledTimes(1);
    expect(mocks.validatePdfLink).toHaveBeenCalledWith(
      PLAN_B,
      'session-id',
      'sess-key'
    );
    expect(files).toEqual([
      { isFresh: true, name: 'plan-a', sourceUrl: PLAN_A, url: PLAN_A },
      { isFresh: false, name: 'plan-b', sourceUrl: PLAN_B, url: PLAN_B },
    ]);
  });

  it('validates every link when the component is not known', async () => {
    mocks.validatePdfLink.mockResolvedValue({ finalUrl: PLAN_A, isPdf: true });

    const files = await buildEngine().extractFiles(COURSE_URL, 101);

    expect(mocks.findFreshForComponent).not.toHaveBeenCalled();
    expect(mocks.validatePdfLink).toHaveBeenCalledTimes(2);
    expect(files.every((file) => file.isFresh === false)).toBe(true);
  });

  it('keeps validating when the stored link is not a pdf anymore', async () => {
    mocks.findFreshForComponent.mockResolvedValue([]);
    mocks.validatePdfLink.mockResolvedValue({
      finalUrl: undefined,
      isPdf: false,
    });

    const files = await buildEngine().extractFiles(
      COURSE_URL,
      101,
      'component'
    );

    expect(mocks.validatePdfLink).toHaveBeenCalledTimes(2);
    expect(files).toEqual([]);
  });
});
