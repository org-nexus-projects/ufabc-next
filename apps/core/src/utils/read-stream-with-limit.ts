import type { Readable } from 'node:stream';

/**
 * Collects a stream into a buffer, aborting as soon as the limit is crossed so
 * a large response cannot grow the process heap without bound.
 */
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
        throw new Error(`Stream exceeded the ${maxBytes} byte limit`);
      }

      chunks.push(bufferChunk);
    }
  } finally {
    stream.destroy();
  }

  return Buffer.concat(chunks);
}
