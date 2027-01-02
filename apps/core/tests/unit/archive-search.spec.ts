import { describe, expect, it, vi } from 'vitest';

import { ComponentArchivesRepository } from '../../src/repositories/component-archives-repository.js';
import { AppContext } from '@/utils/context.js';

const model = vi.hoisted(() => ({
  countDocuments: vi.fn(),
  find: vi.fn(),
}));

vi.mock('../../src/models/ComponentArchive.js', () => ({
  ComponentArchiveModel: model,
}));

function mockModel() {
  const chain = {
    limit: vi.fn(() => chain),
    lean: vi.fn().mockResolvedValue([]),
    populate: vi.fn(() => chain),
    skip: vi.fn(() => chain),
    sort: vi.fn(() => chain),
  };
  model.countDocuments.mockResolvedValue(0);
  model.find.mockReturnValue(chain);
}

describe('ComponentArchivesRepository.findPage search', () => {
  it('matches the file name case-insensitively', async () => {
    mockModel();
    const repository = new ComponentArchivesRepository(new AppContext());

    await repository.findPage({ limit: 20, page: 1, q: 'plano' });

    expect(model.find).toHaveBeenCalledWith({
      file_name: { $options: 'i', $regex: 'plano' },
      status: { $ne: 'deleted' },
    });
    expect(model.countDocuments).toHaveBeenCalledWith({
      file_name: { $options: 'i', $regex: 'plano' },
      status: { $ne: 'deleted' },
    });
  });

  it('escapes regex characters typed by the user', async () => {
    mockModel();
    const repository = new ComponentArchivesRepository(new AppContext());

    await repository.findPage({ limit: 20, page: 1, q: 'aula (1).pdf' });

    expect(model.find).toHaveBeenCalledWith({
      file_name: { $options: 'i', $regex: 'aula \\(1\\)\\.pdf' },
      status: { $ne: 'deleted' },
    });
  });

  it('does not filter by file name without a search', async () => {
    mockModel();
    const repository = new ComponentArchivesRepository(new AppContext());

    await repository.findPage({ limit: 20, page: 1, source: 'cmcc' });

    expect(model.find).toHaveBeenCalledWith({
      source: 'cmcc',
      status: { $ne: 'deleted' },
    });
  });
});
