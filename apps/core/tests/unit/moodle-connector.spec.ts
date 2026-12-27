import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MoodleConnector } from '../../src/connectors/moodle.js';
import { ArchiveDownloadFailed } from '../../src/errors/custom-errors.js';
import { AppContext } from '@/utils/context.js';

const PDF_CONTENT = 'PDF_DATA_FROM_MOODLE';

let server: Server;
let baseUrl: string;
let receivedTraceIds: unknown[];

const connector = new MoodleConnector(new AppContext());

async function readStream(stream: AsyncIterable<unknown>) {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk as Uint8Array));
  }
  return Buffer.concat(chunks);
}

beforeEach(async () => {
  receivedTraceIds = [];
  server = createServer((request, response) => {
    receivedTraceIds.push(request.headers['global-trace-id']);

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

  it('sends the trace id of the context it was built with', async () => {
    for (const globalTraceId of ['first-trace', 'second-trace']) {
      const tracedConnector = new MoodleConnector(
        new AppContext(globalTraceId)
      );
      const download = await tracedConnector.downloadFileStream(
        `${baseUrl}/plain`,
        'session-id',
        'sess-key'
      );
      await readStream(download.stream);
    }

    expect(receivedTraceIds).toEqual(['first-trace', 'second-trace']);
  });
});
