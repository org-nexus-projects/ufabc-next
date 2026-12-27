import { Readable } from 'node:stream';

import { redactHeaders, redactUrl } from '@next/logger/redaction';
import { ofetch } from 'ofetch';
import type { FetchOptions, ResponseType } from 'ofetch';
import type { Logger } from 'pino';

import {
  DOWNLOAD_TIMEOUT_MS,
  MAX_LOG_SIZE,
  TRACING_DIRECTION,
  TRACING_MESSAGES,
} from '@/constants.js';
import { ArchiveDownloadFailed } from '@/errors/custom-errors.js';
import type { AppContext } from '@/utils/context.js';
import { logger } from '@/utils/logger.js';

export type FileDownload = {
  contentLength?: number;
  stream: Readable;
};

type RequesterOptions = {
  context: AppContext;
  baseURL: string;
};

export abstract class BaseRequester {
  protected readonly baseURL: string;
  protected readonly logger: Logger;
  protected readonly redactRequestBody: boolean = false;
  private readonly requester: typeof ofetch;

  constructor({ context, baseURL }: RequesterOptions) {
    this.baseURL = baseURL;
    this.logger = logger.child({
      component: this.constructor.name,
      globalTraceId: context.globalTraceId,
      module: 'connectors',
    });
    this.requester = ofetch.create({
      baseURL,
      headers: { 'global-trace-id': context.globalTraceId },
      onRequest: ({ request, options }) => {
        this.logger.info(
          {
            baseURL,
            body: this.redactRequestBody ? '[redacted]' : options.body,
            direction: TRACING_DIRECTION.OUTGOING,
            headers: redactHeaders(options.headers),
            method: options.method ?? 'GET',
            path: redactUrl(String(request)),
            responseType: options.responseType,
          },
          TRACING_MESSAGES.OUTGOING_REQUEST
        );
      },
      onRequestError: ({ error }) => {
        this.logger.error(
          { direction: TRACING_DIRECTION.OUTGOING, error },
          TRACING_MESSAGES.OUTGOING_REQUEST_FAILED
        );
      },
      onResponse: ({ response, options }) => {
        const logData = {
          body: this.summarizeBody(response._data),
          direction: TRACING_DIRECTION.INCOMING,
          headers: redactHeaders(response.headers),
          method: options.method ?? 'GET',
          responseType: options.responseType ?? 'json',
          status: response.status,
          url: redactUrl(response.url),
        };

        if (response.status >= 500) {
          this.logger.error(
            logData,
            TRACING_MESSAGES.INCOMING_RESPONSE_WITH_5XX_STATUS
          );
          return;
        }

        if (response.status >= 400) {
          this.logger.warn(
            logData,
            TRACING_MESSAGES.INCOMING_RESPONSE_WITH_4XX_STATUS
          );
          return;
        }

        this.logger.info(logData, TRACING_MESSAGES.INCOMING_RESPONSE);
      },
    });
  }

  protected async request<T = unknown>(url: string, options?: FetchOptions) {
    return (await this.requester(url, options)) as T;
  }

  protected async requestRaw<R extends ResponseType = 'json'>(
    url: string,
    options?: FetchOptions<R>
  ) {
    return await this.requester.raw<unknown, R>(url, options);
  }

  protected async download(
    url: string,
    options: { headers?: Headers } = {}
  ): Promise<FileDownload> {
    const response = await this.requestRaw(url, {
      headers: options.headers,
      redirect: 'error',
      responseType: 'stream',
      timeout: DOWNLOAD_TIMEOUT_MS,
    }).catch(() => {
      throw new ArchiveDownloadFailed();
    });

    if (!response._data) {
      throw new ArchiveDownloadFailed();
    }

    return {
      contentLength: this.readContentLength(response.headers),
      stream: Readable.fromWeb(response._data),
    };
  }

  private readContentLength(headers: Headers): number | undefined {
    const contentEncoding = headers.get('content-encoding');
    const isIdentityEncoding =
      contentEncoding === null ||
      contentEncoding === '' ||
      contentEncoding.toLowerCase() === 'identity';

    if (!isIdentityEncoding) {
      return undefined;
    }

    const contentLength = Number(headers.get('content-length'));

    if (!Number.isFinite(contentLength) || contentLength <= 0) {
      return undefined;
    }

    return contentLength;
  }

  private summarizeBody(data: unknown) {
    if (typeof data === 'string') {
      return `[text body: ${Buffer.byteLength(data)} bytes]`;
    }

    if (data instanceof ArrayBuffer) {
      return `[binary body: ${data.byteLength} bytes]`;
    }

    if (data instanceof ReadableStream) {
      return '[stream body]';
    }

    const sizeInBytes = Buffer.byteLength(JSON.stringify(data) ?? '');

    if (sizeInBytes > MAX_LOG_SIZE) {
      return `[json body: ${sizeInBytes} bytes]`;
    }

    return data;
  }
}
