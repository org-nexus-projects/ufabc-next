import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MoodleConnector } from '../../src/connectors/moodle.js';
import { ArchiveDownloadFailed } from '../../src/errors/custom-errors.js';

const PDF_CONTENT = 'PDF_DATA_FROM_MOODLE';

let server: Server;
let baseUrl: string;

const connector = new MoodleConnector();

async function readStream(stream: AsyncIterable<unknown>) {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk as Uint8Array));
  }
  return Buffer.concat(chunks);
}

beforeEach(async () => {
  server = createServer((request, response) => {
    if (request.url === '/plain') {
      response.writeHead(200, {
        'content-length': String(Buffer.byteLength(PDF_CONTENT)),
        'content-type': 'application/pdf',
      });
      response.end(PDF_CONTENT);
      return;
    }

    if (request.url === '/gzip') {
      const compressed = gzipSync(PDF_CONTENT);
      response.writeHead(200, {
        'content-encoding': 'gzip',
        'content-length': String(compressed.byteLength),
        'content-type': 'application/pdf',
      });
      response.end(compressed);
      return;
    }

    response.writeHead(404, { 'content-type': 'text/plain' });
    response.end('not found');
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  const { port } = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => {
      resolve();
    });
  });
});

describe('MoodleConnector.downloadFileStream', () => {
  it('streams the body and reports the advertised Content-Length', async () => {
    const download = await connector.downloadFileStream(
      `${baseUrl}/plain`,
      'session-id',
      'sess-key'
    );

    expect(download.contentLength).toBe(Buffer.byteLength(PDF_CONTENT));
    expect((await readStream(download.stream)).toString()).toBe(PDF_CONTENT);
  });

  it('ignores Content-Length when fetch decoded the body', async () => {
    const download = await connector.downloadFileStream(
      `${baseUrl}/gzip`,
      'session-id',
      'sess-key'
    );

    expect(download.contentLength).toBeUndefined();
    expect((await readStream(download.stream)).toString()).toBe(PDF_CONTENT);
  });

  it('translates a failed download into a domain error', async () => {
    await expect(
      connector.downloadFileStream(
        `${baseUrl}/missing`,
        'session-id',
        'sess-key'
      )
    ).rejects.toBeInstanceOf(ArchiveDownloadFailed);
  });
});
