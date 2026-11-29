import { Readable } from 'node:stream';

import { describe, expect, it } from 'vitest';

import { ArchiveFileTooLarge } from '../../src/errors/custom-errors.js';
import { readStreamWithLimit } from '../../src/utils/read-stream-with-limit.js';

describe('readStreamWithLimit', () => {
  it('concatenates the stream into a buffer', async () => {
    const stream = Readable.from([Buffer.from('ab'), Buffer.from('cd')]);

    const result = await readStreamWithLimit(stream, 10);

    expect(result.toString()).toBe('abcd');
  });

  it('rejects and stops reading above the limit', async () => {
    const stream = Readable.from([Buffer.from('abc'), Buffer.from('de')]);

    await expect(readStreamWithLimit(stream, 4)).rejects.toBeInstanceOf(
      ArchiveFileTooLarge
    );
  });
});
