import { sanitizeHeaders } from '@next/logger/sanitize';
import {
  type FetchOptions,
  type FetchRequest,
  type FetchResponse,
  type MappedResponseType,
  ofetch,
  type ResponseType,
} from 'ofetch';
import type { Logger } from 'pino';

import {
  MAX_LOG_SIZE,
  TRACING_DIRECTION,
  TRACING_MESSAGES,
} from '@/constants.js';
import type { AppContext } from '@/utils/context.js';
import { getClassLogger } from '@/utils/logger.js';

export class BaseRequester {
  protected readonly context: AppContext;
  protected readonly logger: Logger;
  protected readonly requester: ReturnType<typeof ofetch.create>;
  protected readonly baseURL?: string;
  protected readonly redactRequestBody: boolean = false;

  constructor(context: AppContext, baseURL?: string) {
    this.context = context;
    this.logger = getClassLogger(this, {
      globalTraceId: context.globalTraceId,
    });
    this.baseURL = baseURL;
    this.requester = ofetch.create({
      baseURL,
      onRequest: ({ request, options }) => {
        const existingHeaders =
          options.headers instanceof Headers
            ? Object.fromEntries(options.headers.entries())
            : options.headers || {};

        options.headers = {
          ...existingHeaders,
          // @ts-expect-error
          'global-trace-id': this.context.globalTraceId,
        };

        const requestPath = this.getRequestPath(request);
        const fullUrl = this.buildFullUrl(requestPath);

        this.logger.info(
          {
            direction: TRACING_DIRECTION.OUTGOING,
            method: options.method || 'GET',
            url: fullUrl,
            baseURL: this.baseURL,
            path: requestPath,
            headers: sanitizeHeaders(options.headers),
            responseType: options.responseType,
            body: this.redactRequestBody ? '[redacted]' : options.body,
          },
          TRACING_MESSAGES.OUTGOING_REQUEST
        );
      },
      onResponse: ({ response, options }) => {
        const logData = {
          direction: TRACING_DIRECTION.INCOMING,
          method: options.method || 'GET',
          url: response.url,
          status: response.status,
          headers: sanitizeHeaders(response.headers),
          responseType: options.responseType || 'json',
          body: this.summarizeBodyForLogging(response._data),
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
      onResponseError: ({ response }) => {
        this.logger.error(
          {
            direction: TRACING_DIRECTION.INCOMING,
            status: response.status,
            url: response.url,
            data: this.truncateForLogging(response._data),
          },
          TRACING_MESSAGES.INCOMING_REQUEST_FAILED
        );
      },
      onRequestError: ({ error }) => {
        this.logger.error(
          {
            direction: TRACING_DIRECTION.OUTGOING,
            error,
          },
          TRACING_MESSAGES.OUTGOING_REQUEST_FAILED
        );
      },
    });
  }

  protected async request<T = unknown>(
    url: FetchRequest,
    options?: FetchOptions
  ): Promise<T> {
    return this.requester(url, options) as Promise<T>;
  }

  private getRequestPath(request: FetchRequest): string {
    if (typeof request === 'string') {
      return request;
    }

    if (request instanceof Request) {
      return request.url;
    }

    return '';
  }

  private buildFullUrl(requestPath: string): string {
    if (
      requestPath.startsWith('http://') ||
      requestPath.startsWith('https://')
    ) {
      return requestPath;
    }

    if (!this.baseURL) {
      return requestPath;
    }

    if (!requestPath) {
      return this.baseURL;
    }

    if (requestPath.startsWith('/')) {
      return `${this.baseURL}${requestPath}`;
    }

    return `${this.baseURL}/${requestPath}`;
  }

  private buildRequestHeaders(headers: FetchOptions['headers']) {
    const existingHeaders =
      headers instanceof Headers
        ? Object.fromEntries(headers.entries())
        : headers || {};

    return {
      ...existingHeaders,
      'global-trace-id': this.context.globalTraceId,
    };
  }

  protected async requestRaw<R extends ResponseType = 'json'>(
    url: FetchRequest,
    options?: FetchOptions<R>
  ): Promise<FetchResponse<MappedResponseType<R, unknown>>> {
    const requestPath = this.getRequestPath(url);
    const fullUrl = this.buildFullUrl(requestPath);
    const headers = this.buildRequestHeaders(options?.headers);

    this.logger.info(
      {
        direction: TRACING_DIRECTION.OUTGOING,
        method: options?.method || 'GET',
        url: fullUrl,
        baseURL: this.baseURL,
        path: requestPath,
        headers: sanitizeHeaders(headers),
        responseType: options?.responseType,
        body: options?.body,
      },
      TRACING_MESSAGES.OUTGOING_REQUEST
    );

    try {
      const response = await ofetch.raw<unknown, R>(url, {
        ...options,
        headers,
      });

      this.logger.info(
        {
          direction: TRACING_DIRECTION.INCOMING,
          method: options?.method || 'GET',
          url: response.url,
          status: response.status,
          headers: sanitizeHeaders(response.headers),
        },
        TRACING_MESSAGES.INCOMING_RESPONSE
      );

      return response;
    } catch (error) {
      this.logger.error(
        {
          direction: TRACING_DIRECTION.OUTGOING,
          error,
        },
        TRACING_MESSAGES.OUTGOING_REQUEST_FAILED
      );
      throw error;
    }
  }

  // Moodle pages and PDFs are large; log only their size, never the content.
  protected summarizeBodyForLogging(data: unknown): unknown {
    if (typeof data === 'string') {
      return `[text body: ${Buffer.byteLength(data, 'utf8')} bytes]`;
    }
    if (data instanceof ArrayBuffer) {
      return `[binary body: ${data.byteLength} bytes]`;
    }
    return this.truncateForLogging(data);
  }

  protected truncateForLogging(data: unknown): unknown {
    if (data === null || data === undefined) {
      return data;
    }

    const stringified = typeof data === 'string' ? data : JSON.stringify(data);
    const sizeInBytes = Buffer.byteLength(stringified, 'utf8');

    if (sizeInBytes > MAX_LOG_SIZE) {
      return `[Data truncated: ${(sizeInBytes / 1024).toFixed(2)}KB exceeds 600KB limit]`;
    }

    return data;
  }
}
