import { Readable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';

import { ArchiveDownloadFailed } from '@/errors/custom-errors.js';

import { BaseRequester } from './base-requester.js';

type MoodleResponse = {
  error: boolean;
  exception?: Record<string, unknown>;
  data: Record<string, unknown>;
};

type MoodleComponentData = {
  id: number;
  fullname: string;
  shortname: string;
  idnumber: string;
  summary: string;
  summaryformat: string;
  startdate: number;
  enddate: number;
  visible: boolean;
  showactivitydates: boolean;
  showcompletionconditions: boolean | null;
  fullnamedisplay: string;
  viewurl: string;
  courseimage: string;
  progress: number;
  hasprogress: boolean;
  isfavourite: boolean;
  hidden: number;
  showshortname: boolean;
  coursecategory: string;
};

export type MoodleComponent = {
  error: boolean;
  data: {
    courses: MoodleComponentData[];
    nextoffset: number;
  };
};

export type MoodleConnectorOptions = {
  globalTraceId?: string;
};

let moodleConnectorInstance: MoodleConnector | null = null;

export type MoodleFileDownload = {
  stream: Readable;
  contentLength?: number;
};

export class MoodleConnector extends BaseRequester {
  private lastRequestTime = 0;
  private readonly minRequestInterval = 300;
  // Serializes the gate so concurrent callers wait their turn instead of all
  // sleeping the same delay and then firing together.
  private rateLimitQueue: Promise<void> = Promise.resolve();

  // singleton constructor: returns the cached instance instead of constructing a new one
  constructor(options: MoodleConnectorOptions = {}) {
    if (moodleConnectorInstance) {
      return moodleConnectorInstance;
    }

    super('https://moodle.ufabc.edu.br', options.globalTraceId);

    moodleConnectorInstance = this;
  }

  async validateToken(sessionId: string, sessKey: string) {
    const body = [
      {
        args: { classification: 'all', limit: 1, offset: 0 },
        index: 0,
        methodname:
          'core_course_get_enrolled_courses_by_timeline_classification',
      },
    ];

    const headers = new Headers();
    headers.set('Cookie', `MoodleSession=${sessionId}`);
    headers.set('Content-Type', 'application/json');
    headers.set('X-Requested-With', 'XMLHttpRequest');

    const response = await this.request<MoodleResponse[]>(
      '/lib/ajax/service.php?',
      {
        body,
        headers,
        method: 'POST',
        query: {
          sesskey: sessKey,
        },
        timeout: 5000,
      }
    );

    return response;
  }

  async getComponents(sessionId: string, sessKey: string) {
    const headers = new Headers();
    headers.set('Cookie', `MoodleSession=${sessionId}`);

    const response = await this.request<MoodleComponent[]>(
      '/lib/ajax/service.php',
      {
        body: [
          {
            args: { classification: 'all', limit: 0, offset: 0 },
            index: 0,
            methodname:
              'core_course_get_enrolled_courses_by_timeline_classification',
          },
        ],
        credentials: 'include',
        headers,
        method: 'POST',
        query: {
          sesskey: sessKey,
        },
      }
    );
    return response;
  }

  async getComponentContentsPage(sessionId: string, url: string, id: string) {
    const headers = new Headers();
    headers.set('Cookie', `MoodleSession=${sessionId}`);

    const response = await this.request<string>(url, {
      credentials: 'include',
      headers,
      query: {
        id,
      },
      responseType: 'text',
    });

    return response;
  }

  async getUserPage(sessionId: string) {
    const headers = new Headers();
    headers.set('Cookie', `MoodleSession=${sessionId}`);

    const response = await this.request<string>('/user/profile.php', {
      credentials: 'include',
      headers,
      method: 'GET',
      responseType: 'text',
      timeout: 10_000,
    });

    return response;
  }

  async getUsersByCoursePage(
    sessionId: string,
    courseId: number
  ): Promise<string | null> {
    const headers = new Headers();
    headers.set('Cookie', `MoodleSession=${sessionId}`);

    try {
      return await this.request<string>('/user/index.php', {
        headers,
        method: 'GET',
        query: { id: courseId, roleid: 3 },
        responseType: 'text',
        timeout: 10_000,
      });
    } catch (error) {
      this.getLogger().warn(
        { courseId, error },
        'Failed to fetch course participants page'
      );
      return null;
    }
  }

  async downloadFileStream(
    url: string,
    sessionId: string,
    sessKey: string
  ): Promise<MoodleFileDownload> {
    await this.rateLimit();

    const headers = new Headers();
    headers.set('Cookie', `MoodleSession=${sessionId}`);
    headers.set('sesskey', sessKey);

    const response = await this.requestRaw(url, {
      headers,
      responseType: 'stream',
      timeout: 60_000,
    }).catch(() => {
      // ofetch throws on non-2xx responses; the base requester already logged it.
      throw new ArchiveDownloadFailed();
    });

    if (!response._data) {
      throw new ArchiveDownloadFailed();
    }

    return {
      contentLength: this.readContentLength(response.headers),
      stream: Readable.from(response._data),
    };
  }

  /**
   * Only trusts the header when the body was not decoded by fetch. A compressed
   * response reports the compressed size, which would corrupt a streamed upload.
   */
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

  private async rateLimit(): Promise<void> {
    const waitForTurn = this.rateLimitQueue.then(async () => {
      const timeSinceLastRequest = Date.now() - this.lastRequestTime;

      if (timeSinceLastRequest < this.minRequestInterval) {
        await sleep(this.minRequestInterval - timeSinceLastRequest);
      }

      this.lastRequestTime = Date.now();
    });

    this.rateLimitQueue = waitForTurn.catch(() => undefined);

    await waitForTurn;
  }

  async validatePdfLink(url: string, sessionId: string, sessionKey: string) {
    await this.rateLimit();

    try {
      let finalUrl = url;
      let contentType: string | null = null;

      const response = await this.requestRaw(url, {
        headers: {
          Cookie: `MoodleSession=${sessionId}`,
          sesskey: sessionKey,
        },
        method: 'HEAD',
        retry: 1,
        retryDelay: 500,
        timeout: 10_000,
      });

      finalUrl = response.url || url;
      contentType = response.headers.get('Content-Type');

      const isPdf =
        contentType?.includes('application/pdf') ||
        finalUrl.toLowerCase().endsWith('.pdf');

      return {
        finalUrl: isPdf ? finalUrl : undefined,
        isPdf,
      };
    } catch {
      // Some servers don't support HEAD requests, try GET with range header
      try {
        let finalUrl = url;
        let contentType: string | null = null;

        const response = await this.requestRaw(url, {
          credentials: 'include',
          headers: {
            Cookie: `MoodleSession=${sessionId}`,
            Range: 'bytes=0-0', // Only get first byte
            sesskey: sessionKey,
          },
          method: 'GET',
          retry: 0,
          timeout: 10_000,
        });

        finalUrl = response.url || url;
        contentType = response.headers.get('Content-Type');

        const isPdf =
          contentType?.includes('application/pdf') ||
          finalUrl.toLowerCase().endsWith('.pdf');

        return {
          finalUrl: isPdf ? finalUrl : undefined,
          isPdf,
        };
      } catch {
        // If both fail, it's likely not accessible or not a PDF
        return { finalUrl: undefined, isPdf: false };
      }
    }
  }
}
