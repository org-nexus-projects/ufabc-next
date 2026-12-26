import type { FastifyInstance } from 'fastify';

import { S3Client } from '@aws-sdk/client-s3';
import { fastifyPlugin as fp } from 'fastify-plugin';

import { getAWSClientOptions } from '@/utils/aws-client-options.js';
import { s3Client } from '@/utils/s3-client.js';

export default fp(
  async (app: FastifyInstance) => {
    s3Client.register(new S3Client(getAWSClientOptions(app.config)));

    app.log.info(
      {
        localstack: app.config.USE_LOCALSTACK,
        endpoint: app.config.LOCALSTACK_ENDPOINT ?? 'native',
      },
      '[AWS] S3 client registered'
    );
  },
  { name: 'aws' }
);
