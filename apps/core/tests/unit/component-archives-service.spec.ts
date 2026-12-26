import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ComponentArchivesService } from '../../src/services/component-archives-service.js';
import { AppContext } from '@/utils/context.js';

const mocks = vi.hoisted(() => ({
  downloadAndUpload: vi.fn(),
  findOrCreateForProcessing: vi.fn(),
  markChecked: vi.fn(),
  markFailed: vi.fn(),
  markStored: vi.fn(),
}));

vi.mock('../../src/repositories/component-archives-repository.js', () => ({
  ComponentArchivesRepository: vi.fn(function ComponentArchivesRepository() {
    return {
      findOrCreateForProcessing: mocks.findOrCreateForProcessing,
      markChecked: mocks.markChecked,
      markFailed: mocks.markFailed,
      markStored: mocks.markStored,
    };
  }),
}));

vi.mock('../../src/services/archive-engine.js', () => ({
  ArchiveEngine: vi.fn(function ArchiveEngine() {
    return {
      downloadAndUpload: mocks.downloadAndUpload,
    };
  }),
}));

function buildService() {
  return new ComponentArchivesService(new AppContext());
}

describe('ComponentArchivesService.processArchive', () => {
  beforeEach(() => {
    mocks.downloadAndUpload.mockReset();
    mocks.findOrCreateForProcessing.mockReset();
    mocks.markChecked.mockReset();
    mocks.markFailed.mockReset();
    mocks.markStored.mockReset();
  });

  it('marks a created archive stored when the checksum is unchanged', async () => {
    mocks.findOrCreateForProcessing.mockResolvedValue({
      _id: 'archive-id',
      checksum: 'abc',
      last_checked_at: null,
      s3_key: '/archives/1/plan.pdf',
      status: 'created',
    });
    mocks.downloadAndUpload.mockResolvedValue({
      checksum: 'abc',
      pdfName: 'plan.pdf',
      s3Key: '/archives/1/plan.pdf',
    });

    const result = await buildService().processArchive({
      bucket: 'bucket',
      componentId: 'component',
      rawUrl: 'https://moodle/pluginfile.php/1/plan.pdf',
    });

    expect(mocks.markStored).toHaveBeenCalledWith('archive-id', {
      checksum: 'abc',
      fileName: 'plan.pdf',
      s3Key: '/archives/1/plan.pdf',
    });
    expect(mocks.markChecked).not.toHaveBeenCalled();
    expect(result.success).toBe(true);
  });

  it('only marks a stored archive checked when the checksum is unchanged', async () => {
    mocks.findOrCreateForProcessing.mockResolvedValue({
      _id: 'archive-id',
      checksum: 'abc',
      last_checked_at: null,
      s3_key: '/archives/1/plan.pdf',
      status: 'stored',
    });
    mocks.downloadAndUpload.mockResolvedValue({
      checksum: 'abc',
      pdfName: 'plan.pdf',
      s3Key: '/archives/1/plan.pdf',
    });

    await buildService().processArchive({
      bucket: 'bucket',
      componentId: 'component',
      rawUrl: 'https://moodle/pluginfile.php/1/plan.pdf',
    });

    expect(mocks.markChecked).toHaveBeenCalledWith('archive-id');
    expect(mocks.markStored).not.toHaveBeenCalled();
  });

  it('does not downgrade an archive that already has a stored file', async () => {
    mocks.findOrCreateForProcessing.mockResolvedValue({
      _id: 'archive-id',
      checksum: null,
      last_checked_at: null,
      s3_key: '/archives/1/plan.pdf',
      status: 'failed',
    });
    mocks.downloadAndUpload.mockResolvedValue(null);

    const result = await buildService().processArchive({
      bucket: 'bucket',
      componentId: 'component',
      rawUrl: 'https://moodle/pluginfile.php/1/plan.pdf',
    });

    expect(mocks.markFailed).not.toHaveBeenCalled();
    expect(result.success).toBe(false);
  });

  it('marks failed when the archive has no stored file', async () => {
    mocks.findOrCreateForProcessing.mockResolvedValue({
      _id: 'archive-id',
      checksum: null,
      last_checked_at: null,
      s3_key: null,
      status: 'created',
    });
    mocks.downloadAndUpload.mockResolvedValue(null);

    await buildService().processArchive({
      bucket: 'bucket',
      componentId: 'component',
      rawUrl: 'https://moodle/pluginfile.php/1/plan.pdf',
    });

    expect(mocks.markFailed).toHaveBeenCalledWith('archive-id', {
      reason: 'missing_session',
    });
  });
});
