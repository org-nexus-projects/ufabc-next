import type { Readable } from 'node:stream';

import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Logger } from 'pino';

import { Config } from '@/config.js';
import { S3_UPLOAD_STREAM_BUFFER_BYTES } from '@/constants.js';
import type { AppContext } from '@/utils/context.js';
import { logger } from '@/utils/logger.js';

type UploadInput = {
  key: string;
  body: Buffer | Readable;
  contentLength?: number;
};

const client = new S3Client({
  credentials: {
    accessKeyId: Config.AWS_ACCESS_KEY_ID,
    secretAccessKey: Config.AWS_SECRET_ACCESS_KEY,
  },
  endpoint: Config.USE_LOCALSTACK ? Config.LOCALSTACK_ENDPOINT : undefined,
  forcePathStyle: Config.USE_LOCALSTACK,
  region: Config.AWS_REGION,
  requestStreamBufferSize: S3_UPLOAD_STREAM_BUFFER_BYTES,
});

export class StorageConnector {
  private readonly bucket = Config.AWS_BUCKET;
  private readonly logger: Logger;

  constructor(context: AppContext) {
    this.logger = logger.child({
      component: 'StorageConnector',
      globalTraceId: context.globalTraceId,
      module: 'connectors',
    });
  }

  async upload({ key, body, contentLength }: UploadInput) {
    const params = {
      Body: body,
      Bucket: this.bucket,
      ContentLength: contentLength,
      Key: key,
    };

    try {
      if (contentLength === undefined && !Buffer.isBuffer(body)) {
        const upload = new Upload({
          client,
          leavePartsOnError: false,
          params,
        });
        await upload.done();
      } else {
        await client.send(new PutObjectCommand(params));
      }
    } catch (error) {
      this.logger.error({ error, key }, 'Storage upload failed');
      throw error;
    }

    this.logger.info({ key }, 'Storage upload finished');
  }

  async getPresignedUrl(key: string, ttlSeconds: number) {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });

    return await getSignedUrl(client, command, { expiresIn: ttlSeconds });
  }
}
