import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';

import { ARCHIVE_MAX_FAILURE_EVENTS } from '../../src/constants.js';
import { ComponentArchivesRepository } from '../../src/repositories/component-archives-repository.js';
import { AppContext } from '@/utils/context.js';

function buildModel(failureCount: number, updated: unknown) {
  const aggregate = vi.fn().mockResolvedValue([{ failureCount }]);
  const findOneAndUpdate = vi.fn().mockResolvedValue(updated);
  return { aggregate, findOneAndUpdate };
}

describe('ComponentArchivesRepository.markFailed', () => {
  it('keeps an archive stored when it already has a file', async () => {
    const model = buildModel(0, null);
    const repository = new ComponentArchivesRepository(new AppContext(), {
      model: model as never,
    });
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
    const model = buildModel(0, { _id: 'archive' });
    const repository = new ComponentArchivesRepository(new AppContext(), {
      model: model as never,
    });

    const result = await repository.markFailed(new Types.ObjectId(), {
      reason: 'missing_session',
    });

    expect(result).toBe(true);
    expect(model.findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  it('stops at the failure event cap', async () => {
    const model = buildModel(ARCHIVE_MAX_FAILURE_EVENTS, null);
    const repository = new ComponentArchivesRepository(new AppContext(), {
      model: model as never,
    });

    const result = await repository.markFailed(new Types.ObjectId(), {});

    expect(result).toBe(false);
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
