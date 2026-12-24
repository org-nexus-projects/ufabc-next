import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ArchiveFileTooLarge,
  ArchiveStorageUnavailable,
} from '../../src/errors/custom-errors.js';
import { ArchiveEngine } from '../../src/services/archive-engine.js';

vi.mock('../../src/constants.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, MAX_ARCHIVE_BYTES: 1024 };
});

const mocks = vi.hoisted(() => ({
  downloadFileStream: vi.fn(),
  upload: vi.fn(),
}));

vi.mock('../../src/connectors/moodle.js', () => ({
  MoodleConnector: vi.fn(function MoodleConnector() {
    return {
      downloadFileStream: mocks.downloadFileStream,
    };
  }),
}));
vi.mock('../../src/models/Teacher.js', () => ({ findTeacher: vi.fn() }));
vi.mock('../../src/repositories/components-repository.js', () => ({
  ComponentsRepository: vi.fn(function ComponentsRepository() {
    return {};
  }),
}));

const PDF_CONTENT = 'PDF_DATA_FOR_MEMORY_TEST';
const PDF_URL = 'https://moodle.ufabc.edu.br/pluginfile.php/1/plan.pdf';

function sha256(value: Buffer | string) {
  return createHash('sha256').update(value).digest('hex');
}

function buildEngine() {
  return new ArchiveEngine({
    session: { sessKey: 'sess-key', sessionId: 'session-id' },
    s3Connector: { upload: mocks.upload } as never,
  });
}

function fakeUpload() {
  let uploadedBody: unknown;
  let uploadedLength: number | undefined;
  let uploadedBytes: Buffer | undefined;

  mocks.upload.mockImplementation(
    async (
      _bucket: string,
      _key: string,
      body: Buffer | Readable,
      contentLength?: number
    ) => {
      uploadedBody = body;
      uploadedLength = contentLength;

      if (Buffer.isBuffer(body)) {
        uploadedBytes = body;
        return;
      }

      const chunks: Buffer[] = [];
      for await (const chunk of body) {
        chunks.push(chunk as Buffer);
      }
      uploadedBytes = Buffer.concat(chunks);
    }
  );

  return {
    get body() {
      return uploadedBody;
    },
    get bytes() {
      return uploadedBytes;
    },
    get length() {
      return uploadedLength;
    },
  };
}

describe('ArchiveEngine.downloadAndUpload', () => {
  beforeEach(() => {
    mocks.downloadFileStream.mockReset();
    mocks.upload.mockReset();
  });

  it('streams the PDF into S3 when Content-Length is present', async () => {
    const upload = fakeUpload();
    mocks.downloadFileStream.mockResolvedValue({
      contentLength: Buffer.byteLength(PDF_CONTENT),
      stream: Readable.from([Buffer.from(PDF_CONTENT)]),
    });

    const result = await buildEngine().downloadAndUpload(
      PDF_URL,
      'component-id',
      'bucket'
    );

    expect(upload.body).toBeInstanceOf(Readable);
    expect(upload.length).toBe(Buffer.byteLength(PDF_CONTENT));
    expect(upload.bytes?.toString()).toBe(PDF_CONTENT);
    expect(result?.checksum).toBe(sha256(PDF_CONTENT));
    expect(result?.s3Key).toBe('/archives/component-id/plan.pdf');
  });

  it('streams the PDF into S3 when Content-Length is absent', async () => {
    const upload = fakeUpload();
    mocks.downloadFileStream.mockResolvedValue({
      contentLength: undefined,
      stream: Readable.from([Buffer.from(PDF_CONTENT)]),
    });

    const result = await buildEngine().downloadAndUpload(
      PDF_URL,
      'component-id',
      'bucket'
    );

    expect(upload.body).toBeInstanceOf(Readable);
    expect(upload.length).toBeUndefined();
    expect(upload.bytes?.toString()).toBe(PDF_CONTENT);
    expect(result?.checksum).toBe(sha256(PDF_CONTENT));
  });

  it('propagates download failures', async () => {
    fakeUpload();
    mocks.downloadFileStream.mockRejectedValue(
      new Error('Failed to download PDF: 404 Not Found')
    );

    await expect(
      buildEngine().downloadAndUpload(PDF_URL, 'component-id', 'bucket')
    ).rejects.toThrow(/Failed to download/);
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it('fails with a domain error when the archive exceeds the size limit', async () => {
    fakeUpload();
    mocks.downloadFileStream.mockResolvedValue({
      contentLength: undefined,
      stream: Readable.from([Buffer.alloc(700, 'a'), Buffer.alloc(700, 'b')]),
    });

    await expect(
      buildEngine().downloadAndUpload(PDF_URL, 'component-id', 'bucket')
    ).rejects.toBeInstanceOf(ArchiveFileTooLarge);
  });

  it('fails with a domain error when storage is not configured', async () => {
    const engine = new ArchiveEngine({
      session: { sessKey: 'sess-key', sessionId: 'session-id' },
    });

    await expect(
      engine.downloadAndUpload(PDF_URL, 'component-id', 'bucket')
    ).rejects.toBeInstanceOf(ArchiveStorageUnavailable);
    expect(mocks.downloadFileStream).not.toHaveBeenCalled();
  });

  it('returns null without a Moodle session', async () => {
    const engine = new ArchiveEngine({
      s3Connector: { upload: mocks.upload } as never,
    });

    const result = await engine.downloadAndUpload(
      PDF_URL,
      'component-id',
      'bucket'
    );

    expect(result).toBeNull();
    expect(mocks.downloadFileStream).not.toHaveBeenCalled();
  });
});
