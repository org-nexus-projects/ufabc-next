import { ArchiveFileTooLarge } from '@/errors/custom-errors.js';

export async function* limitStream(
  source: AsyncIterable<Buffer>,
  maxBytes: number
) {
  let totalBytes = 0;

  for await (const chunk of source) {
    totalBytes += chunk.byteLength;

    if (totalBytes > maxBytes) {
      throw new ArchiveFileTooLarge(maxBytes);
    }

    yield chunk;
  }
}
