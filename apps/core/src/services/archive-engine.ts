import { createHash, type Hash } from 'node:crypto';
import { Readable } from 'node:stream';

import { load } from 'cheerio';

import { MoodleConnector } from '@/connectors/moodle.js';
import type { S3Connector } from '@/connectors/s3-connector.js';
import {
  ARCHIVE_RECHECK_TTL_MS,
  MAX_ARCHIVE_BYTES,
  PDF_VALIDATION_CONCURRENCY,
} from '@/constants.js';
import {
  ArchiveFileTooLarge,
  ArchiveParseFailed,
  ArchiveStorageUnavailable,
} from '@/errors/custom-errors.js';
import { ComponentArchivesRepository } from '@/repositories/component-archives-repository.js';
import { componentArchiveSchema } from '@/schemas/v2/components.js';
import { logger as baseLogger } from '@/utils/logger.js';

export type MoodleSession = {
  sessionId: string;
  sessKey: string;
};

export class ArchiveEngine {
  private readonly logger;
  private readonly moodleConnector;
  private readonly archivesRepository: ComponentArchivesRepository;
  private readonly session?: MoodleSession;
  private readonly s3Connector?: S3Connector;

  constructor({
    globalTraceId,
    session,
    s3Connector,
  }: {
    globalTraceId?: string;
    session?: MoodleSession;
    s3Connector?: S3Connector;
  } = {}) {
    this.logger = baseLogger.child({ globalTraceId });
    this.moodleConnector = new MoodleConnector({ globalTraceId });
    this.archivesRepository = new ComponentArchivesRepository({
      globalTraceId,
    });
    this.session = session;
    this.s3Connector = s3Connector;
  }

  async getUserEmail(sessionId: string): Promise<string | null> {
    const userPage = await this.moodleConnector.getUserPage(sessionId);
    const $ = load(userPage);
    const email = $(
      '#region-main > div > div > div.userprofile > div > section:nth-child(1) > div > ul > li:nth-child(2) > dl > dd > a'
    ).text();

    return email || null;
  }

  async fetchAndValidateCourses(session: MoodleSession) {
    const [moodleCourses] = await this.moodleConnector.getComponents(
      session.sessionId,
      session.sessKey
    );
    const parsed = componentArchiveSchema.safeParse(
      moodleCourses?.data?.courses
    );

    if (!parsed.success) {
      this.logger.warn(
        { error: parsed.error.message },
        'Failed to parse component archives'
      );
      throw new ArchiveParseFailed(parsed.error.message);
    }

    return parsed.data;
  }

  async extractTeacherNames(courseId: number) {
    if (!this.session) {
      this.logger.warn('No session available for teacher extraction');
      return [];
    }

    const html = await this.moodleConnector.getUsersByCoursePage(
      this.session.sessionId,
      courseId
    );

    if (html === null) {
      return [];
    }

    const $ = load(html);
    const teacherNames: string[] = [];

    $('a[href*="user/view.php"]').each((_index, el) => {
      $(el).find('.userinitials').remove();
      const name = $(el).text().trim();
      if (name && name.length > 2 && !/^\d+$/u.test(name)) {
        teacherNames.push(name);
      }
    });

    const uniqueNames = [...new Set(teacherNames)];

    this.logger.info(
      { count: uniqueNames.length, courseId, teacherNames: uniqueNames },
      'Found teachers via user/index.php'
    );

    return uniqueNames;
  }

  async extractFiles(
    viewurl: string,
    moodleCourseId: number,
    componentId: string
  ) {
    const url = new URL(viewurl);
    const page = await this.moodleConnector.getComponentContentsPage(
      this.session?.sessionId ?? '',
      url.pathname,
      moodleCourseId.toString()
    );

    const $ = load(page);
    const potentialLinks: Array<{ href: string; name: string }> = [];

    $('div.activityname').each((_index, el) => {
      const href = $(el).find('a').attr('href');
      const name = $(el).find('span.instancename').text();
      if (href !== undefined && name) {
        potentialLinks.push({ href, name });
      }
    });

    $('a[href*="/mod/resource/"]').each((_index, el) => {
      const link = $(el).attr('href');
      const name = $(el).text().trim();
      if (
        link !== undefined &&
        name &&
        !potentialLinks.some((p) => p.href === link)
      ) {
        potentialLinks.push({ href: link, name });
      }
    });

    $('a[href*="/pluginfile.php/"]').each((_index, el) => {
      const link = $(el).attr('href');
      const trimmedText = $(el).text().trim();
      let name = trimmedText;
      if (name === '') {
        const titleAttr = $(el).attr('title');
        name =
          titleAttr !== undefined && titleAttr !== '' ? titleAttr : 'documento';
      }

      if (
        link !== undefined &&
        link.toLowerCase().endsWith('.pdf') &&
        !potentialLinks.some((p) => p.href === link)
      ) {
        potentialLinks.push({ href: link, name });
      }
    });

    const checkedAfter = new Date(Date.now() - ARCHIVE_RECHECK_TTL_MS);
    const freshSourceUrls = await this.archivesRepository.findFreshSourceUrls(
      componentId,
      checkedAfter
    );
    const freshLinks = new Set(freshSourceUrls);

    const validatedLinks: Array<{
      isFresh: boolean;
      name: string;
      sourceUrl: string;
      url?: string;
    }> = [];
    const linksToValidate: Array<{ href: string; name: string }> = [];

    for (const candidate of potentialLinks) {
      if (freshLinks.has(candidate.href)) {
        validatedLinks.push({
          isFresh: true,
          name: candidate.name,
          sourceUrl: candidate.href,
        });
        continue;
      }

      linksToValidate.push(candidate);
    }

    for (
      let start = 0;
      start < linksToValidate.length;
      start += PDF_VALIDATION_CONCURRENCY
    ) {
      const batch = linksToValidate.slice(
        start,
        start + PDF_VALIDATION_CONCURRENCY
      );
      const batchResults = await Promise.all(
        batch.map(async ({ href, name }) => {
          const { isPdf, finalUrl } =
            await this.moodleConnector.validatePdfLink(
              href,
              this.session?.sessionId ?? '',
              this.session?.sessKey ?? ''
            );

          if (!isPdf || finalUrl === undefined || finalUrl === '') {
            return null;
          }
          return { isFresh: false, name, sourceUrl: href, url: finalUrl };
        })
      );

      for (const result of batchResults) {
        if (result !== null) {
          validatedLinks.push(result);
        }
      }
    }

    return validatedLinks;
  }

  async downloadAndUpload(rawUrl: string, componentId: string, bucket: string) {
    if (!this.session) {
      this.logger.warn(
        { componentId, rawUrl },
        'No Moodle session available, skipping PDF download'
      );
      return null;
    }

    const s3Connector = this.s3Connector;

    if (!s3Connector) {
      throw new ArchiveStorageUnavailable();
    }

    const url = new URL(rawUrl);
    const filename = this.extractFilenameFromUrl(url);
    const sanitizedFilename = ArchiveEngine.sanitizeFilename(filename);
    const s3Key = `/archives/${componentId}/${sanitizedFilename}`;

    const download = await this.moodleConnector.downloadFileStream(
      url.href,
      this.session.sessionId,
      this.session.sessKey
    );

    const hash = createHash('sha256');
    const hashingStream = Readable.from(
      this.hashChunks(download.stream, hash, componentId, s3Key)
    );

    try {
      await s3Connector.upload(
        bucket,
        s3Key,
        hashingStream,
        download.contentLength
      );
    } catch (error) {
      hashingStream.destroy();
      throw error;
    }

    return {
      checksum: hash.digest('hex'),
      pdfName: sanitizedFilename,
      s3Key,
    };
  }

  private async *hashChunks(
    source: AsyncIterable<Buffer>,
    hash: Hash,
    componentId: string,
    s3Key: string
  ) {
    let totalBytes = 0;

    for await (const chunk of source) {
      totalBytes += chunk.byteLength;

      if (totalBytes > MAX_ARCHIVE_BYTES) {
        this.logger.warn(
          { componentId, maxBytes: MAX_ARCHIVE_BYTES, s3Key, totalBytes },
          'Archive exceeds the size limit'
        );
        throw new ArchiveFileTooLarge(MAX_ARCHIVE_BYTES);
      }

      hash.update(chunk);
      yield chunk;
    }
  }

  private extractFilenameFromUrl(url: URL): string {
    const { pathname } = url;
    this.logger.info(
      { pathname, url: url.href },
      'Extracting filename from URL'
    );
    const segments = pathname
      .split('/')
      .filter((segment) => segment.length > 0);
    const lastSegment = segments.at(-1) ?? 'document.pdf';

    try {
      return decodeURIComponent(lastSegment);
    } catch {
      return lastSegment;
    }
  }

  private static sanitizeFilename(filename: string): string {
    const invalidChars = /[<>:"|?*\s]/u;

    let sanitizedChars = '';
    for (const char of filename) {
      const code = char.codePointAt(0);
      const isInvalid =
        invalidChars.test(char) || (code !== undefined && code <= 31);
      sanitizedChars += isInvalid ? '_' : char;
    }

    let sanitized = sanitizedChars.replaceAll(/_{2,}/gu, '_').trim();

    if (!sanitized.toLowerCase().endsWith('.pdf')) {
      sanitized = `${sanitized}.pdf`;
    }

    if (sanitized.length > 255) {
      const ext = '.pdf';
      const nameWithoutExt = sanitized.slice(0, 255 - ext.length);
      sanitized = `${nameWithoutExt}${ext}`;
    }

    return sanitized || 'document.pdf';
  }
}
