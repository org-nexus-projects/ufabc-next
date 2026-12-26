import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';

import { ARCHIVE_MAX_FAILURE_EVENTS } from '../../src/constants.js';
import { ComponentArchivesRepository } from '../../src/repositories/component-archives-repository.js';
import { AppContext } from '@/utils/context.js';

const model = vi.hoisted(() => ({
  aggregate: vi.fn(),
  findOneAndUpdate: vi.fn(),
}));

vi.mock('../../src/models/ComponentArchive.js', () => ({
  ComponentArchiveModel: model,
}));

function mockModel(failureCount: number, updated: unknown) {
  model.aggregate.mockResolvedValue([{ failureCount }]);
  model.findOneAndUpdate.mockResolvedValue(updated);
}

describe('ComponentArchivesRepository.markFailed', () => {
  it('keeps an archive stored when it already has a file', async () => {
    mockModel(0, null);
    const repository = new ComponentArchivesRepository(new AppContext());
    const archiveId = new Types.ObjectId();

    const result = await repository.markFailed(archiveId, { reason: 'timeout' });

    expect(result).toBe(false);
    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: archiveId,
        s3_key: { $in: [null, ''] },
        status: { $ne: 'stored' },
      },
      {
        $push: {
          timeline: { metadata: { reason: 'timeout' }, status: 'failed' },
        },
        $set: { status: 'failed' },
      }
    );
  });

  it('marks failed when the archive has no stored file', async () => {
    mockModel(0, { _id: 'archive' });
    const repository = new ComponentArchivesRepository(new AppContext());

    const result = await repository.markFailed(new Types.ObjectId(), {
      reason: 'missing_session',
    });

    expect(result).toBe(true);
    expect(model.findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  it('stops at the failure event cap', async () => {
    mockModel(ARCHIVE_MAX_FAILURE_EVENTS, null);
    const repository = new ComponentArchivesRepository(new AppContext());

    const result = await repository.markFailed(new Types.ObjectId(), {});

    expect(result).toBe(false);
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
