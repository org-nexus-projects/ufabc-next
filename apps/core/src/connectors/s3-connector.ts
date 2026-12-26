import { Readable } from 'node:stream';

import {
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import type { S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import type { AppContext } from '@/utils/context.js';
import { s3Client } from '@/utils/s3-client.js';

import { BaseAWSConnector } from './base-aws-connector.js';

export class S3Connector extends BaseAWSConnector<S3Client> {
  constructor(context: AppContext) {
    super(context, s3Client.get());
  }

  async upload(
    bucket: string,
    key: string,
    body: Buffer | Uint8Array | Blob | string | Readable,
    contentLength?: number
  ) {
    if (contentLength === undefined && body instanceof Readable) {
      const upload = new Upload({
        client: this.client,
        leavePartsOnError: false,
        params: { Body: body, Bucket: bucket, Key: key },
      });

      return await this.sendLogged('Upload', () => upload.done());
    }

    const command = new PutObjectCommand({
      Body: body,
      Bucket: bucket,
      ContentLength: contentLength,
      Key: key,
    });
    return await this.sendLogged('PutObject', () => this.client.send(command));
  }

  async getObject(bucket: string, key: string) {
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    });
    return await this.sendLogged('GetObject', () => this.client.send(command));
  }

  async getPresignedUrl(bucket: string, key: string, ttlSeconds: number) {
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    });
    return await getSignedUrl(this.client, command, {
      expiresIn: ttlSeconds,
    });
  }

  async list(bucket: string) {
    const command = new ListObjectsV2Command({
      Bucket: bucket,
    });
    const result = await this.sendLogged('ListObjectsV2', () =>
      this.client.send(command)
    );

    if (!result.Contents) {
      return [];
    }

    const files = [];
    for (const item of result.Contents) {
      files.push({
        key: item.Key,
        lastModified: item.LastModified,
        rawSize: item.Size,
        size: this.#formatFileSize(item.Size),
      });
    }
    return files;
  }

  #formatFileSize(size?: number) {
    if (!size) {
      return '0 B';
    }

    if (size < 1024) {
      return `${size} B`;
    }

    if (size < 1024 * 1024) {
      return `${(size / 1024).toFixed(2)} KB`;
    }

    return `${(size / 1024 / 1024).toFixed(2)} MB`;
  }
}
