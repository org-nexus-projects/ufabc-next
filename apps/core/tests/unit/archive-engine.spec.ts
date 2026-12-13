import { describe, expect, it, vi } from 'vitest';

import { ArchiveEngine } from '../../src/services/archive-engine.js';

const moodleMock = vi.hoisted(() => ({ getUsersByCoursePage: vi.fn() }));

vi.mock('../../src/connectors/moodle.js', () => ({
  MoodleConnector: vi.fn(() => moodleMock),
}));

describe('ArchiveEngine teacher handling', () => {
  it('extracts teacher names without the avatar initials', async () => {
    moodleMock.getUsersByCoursePage.mockResolvedValue(`
      <a href="https://moodle.ufabc.edu.br/user/view.php?id=1"><span class="userinitials size-35">JM</span>João Marcelo Borovina Josko</a>
      <a href="https://moodle.ufabc.edu.br/user/view.php?id=2"><img class="userpicture" alt="" />Carlos da Silva dos Santos</a>
    `);

    const engine = new ArchiveEngine({
      session: { sessionId: 'session', sessKey: 'key' },
    });
    const names = await engine.extractTeacherNames(1911);

    expect(names).toEqual([
      'João Marcelo Borovina Josko',
      'Carlos da Silva dos Santos',
    ]);
  });

  it('returns no teachers when the participants page fails', async () => {
    moodleMock.getUsersByCoursePage.mockResolvedValue(null);

    const engine = new ArchiveEngine({
      session: { sessionId: 'session', sessKey: 'key' },
    });

    expect(await engine.extractTeacherNames(1911)).toEqual([]);
  });
});
