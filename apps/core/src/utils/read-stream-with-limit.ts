import type { Readable } from 'node:stream';

import { ArchiveFileTooLarge } from '@/errors/custom-errors.js';

export async function readStreamWithLimit(
  stream: Readable,
  maxBytes: number
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  try {
    for await (const chunk of stream) {
      const bufferChunk = Buffer.isBuffer(chunk)
        ? chunk
        : Buffer.from(chunk as Uint8Array);

      totalBytes += bufferChunk.byteLength;

      if (totalBytes > maxBytes) {
        throw new ArchiveFileTooLarge(maxBytes);
      }

      chunks.push(bufferChunk);
    }
  } finally {
    stream.destroy();
  }

  return Buffer.concat(chunks);
}
