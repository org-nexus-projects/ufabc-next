import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ComponentArchivesService } from '../../src/services/component-archives-service.js';

const mocks = vi.hoisted(() => ({
  downloadAndUpload: vi.fn(),
  findOrCreateForProcessing: vi.fn(),
  markChecked: vi.fn(),
  markFailed: vi.fn(),
  markStored: vi.fn(),
}));

vi.mock('../../src/repositories/component-archives-repository.js', () => ({
  ComponentArchivesRepository: vi.fn(() => ({
    findOrCreateForProcessing: mocks.findOrCreateForProcessing,
    markChecked: mocks.markChecked,
    markFailed: mocks.markFailed,
    markStored: mocks.markStored,
  })),
}));
vi.mock('../../src/services/archive-engine.js', () => ({
  ArchiveEngine: vi.fn(() => ({ downloadAndUpload: mocks.downloadAndUpload })),
}));

const RAW_URL = 'https://moodle.ufabc.edu.br/pluginfile.php/1/plan-a.pdf';
const SOURCE_URL = 'https://moodle.ufabc.edu.br/mod/resource/view.php?id=9';

function buildService() {
  return new ComponentArchivesService({ globalTraceId: 'trace' });
}

describe('ComponentArchivesService.processArchive', () => {
  beforeEach(() => {
    for (const mock of Object.values(mocks)) {
      mock.mockReset();
    }
  });

  it('records the moodle source url on the archive row', async () => {
    mocks.findOrCreateForProcessing.mockResolvedValue({
      _id: 'archive-id',
      last_checked_at: null,
      status: 'created',
    });
    mocks.downloadAndUpload.mockResolvedValue({
      checksum: 'checksum',
      pdfName: 'plan-a.pdf',
      s3Key: '/archives/component/plan-a.pdf',
    });

    await buildService().processArchive({
      bucket: 'bucket',
      componentId: 'component',
      rawUrl: RAW_URL,
      sourceUrl: SOURCE_URL,
    });

    expect(mocks.findOrCreateForProcessing).toHaveBeenCalledWith(
      'component',
      RAW_URL,
      'moodle',
      SOURCE_URL
    );
  });

  it('keeps working without a source url', async () => {
    mocks.findOrCreateForProcessing.mockResolvedValue({
      _id: 'archive-id',
      last_checked_at: null,
      status: 'created',
    });
    mocks.downloadAndUpload.mockResolvedValue({
      checksum: 'checksum',
      pdfName: 'plan-a.pdf',
      s3Key: '/archives/component/plan-a.pdf',
    });

    await buildService().processArchive({
      bucket: 'bucket',
      componentId: 'component',
      rawUrl: RAW_URL,
    });

    expect(mocks.findOrCreateForProcessing).toHaveBeenCalledWith(
      'component',
      RAW_URL,
      'moodle',
      undefined
    );
  });
});
