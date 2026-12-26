import type { Readable } from 'node:stream';

import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { S3ClientConfig } from '@aws-sdk/client-s3';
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

let sharedClient: S3Client | undefined;

function getSharedClient() {
  if (sharedClient) {
    return sharedClient;
  }

  const options: S3ClientConfig = {
    credentials: {
      accessKeyId: Config.AWS_ACCESS_KEY_ID,
      secretAccessKey: Config.AWS_SECRET_ACCESS_KEY,
    },
    region: Config.AWS_REGION,
    requestStreamBufferSize: S3_UPLOAD_STREAM_BUFFER_BYTES,
  };

  if (Config.USE_LOCALSTACK) {
    options.endpoint = Config.LOCALSTACK_ENDPOINT;
    options.forcePathStyle = true;
    options.tls = false;
  }

  sharedClient = new S3Client(options);

  return sharedClient;
}

export class StorageConnector {
  private readonly bucket = Config.AWS_BUCKET;
  private readonly client: S3Client;
  private readonly logger: Logger;

  constructor(context: AppContext) {
    this.client = getSharedClient();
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
          client: this.client,
          leavePartsOnError: false,
          params,
        });
        await upload.done();
      } else {
        await this.client.send(new PutObjectCommand(params));
      }
    } catch (error) {
      this.logger.error({ error, key }, 'Storage upload failed');
      throw error;
    }

    this.logger.info({ key }, 'Storage upload finished');
  }

  async getPresignedUrl(key: string, ttlSeconds: number) {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });

    return await getSignedUrl(this.client, command, { expiresIn: ttlSeconds });
  }
}
