import { describe, expect, it } from 'vitest';

import { getAWSClientOptions } from '../../src/utils/aws-client-options.js';

/** S3 rejects aws-chunked uploads whose non-final chunks are smaller than this. */
const MIN_S3_CHUNK_BYTES = 8 * 1024;

type ConfigOverrides = {
  USE_LOCALSTACK?: boolean;
};

function buildConfig(overrides: ConfigOverrides = {}) {
  return {
    AWS_ACCESS_KEY_ID: 'access-key-id',
    AWS_REGION: 'us-east-1',
    AWS_SECRET_ACCESS_KEY: 'secret-access-key',
    LOCALSTACK_ENDPOINT: 'http://localhost:4566',
    USE_LOCALSTACK: false,
    ...overrides,
  } as never;
}

describe('getAWSClientOptions', () => {
  it('buffers upload streams above the minimum chunk size S3 accepts', () => {
    const options = getAWSClientOptions(buildConfig());

    expect(options.requestStreamBufferSize).toBeGreaterThanOrEqual(
      MIN_S3_CHUNK_BYTES
    );
  });

  it('keeps the stream buffer when localstack is enabled', () => {
    const options = getAWSClientOptions(buildConfig({ USE_LOCALSTACK: true }));

    expect(options.requestStreamBufferSize).toBeGreaterThanOrEqual(
      MIN_S3_CHUNK_BYTES
    );
  });
});
