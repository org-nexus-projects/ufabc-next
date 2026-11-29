import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';

import { findArchiveQuarter, parseSeasonFromName } from '@next/utils';
import { load } from 'cheerio';

import { MoodleConnector } from '@/connectors/moodle.js';
import type { S3Connector } from '@/connectors/s3-connector.js';
import {
  ARCHIVE_RECHECK_TTL_MS,
  DISCIPLINE_CODE_PATTERN,
  MAX_BUFFERED_PDF_BYTES,
  PDF_VALIDATION_CONCURRENCY,
} from '@/constants.js';
import {
  ArchiveFileTooLarge,
  ArchiveParseFailed,
  ArchiveStorageUnavailable,
} from '@/errors/custom-errors.js';
import type { ComponentDocument } from '@/models/Component.js';
import { findTeacher } from '@/models/Teacher.js';
import { ComponentArchivesRepository } from '@/repositories/component-archives-repository.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import { componentArchiveSchema } from '@/schemas/v2/components.js';
import { logger as baseLogger } from '@/utils/logger.js';

export type MoodleSession = {
  sessionId: string;
  sessKey: string;
};

export type MoodleCourse = {
  viewurl: string;
  fullname: string;
  shortname?: string;
  idnumber?: string;
  id: number;
  startdate?: number;
};

const MAX_KEYWORDS = 5;
const NOISE_KEYWORDS = new Set([
  'turma',
  'prof',
  'profa',
  'professor',
  'professora',
  'noturno',
  'diurno',
  'matutino',
  'vespertino',
]);

export class ArchiveEngine {
  private readonly logger;
  private readonly moodleConnector;
  private readonly componentsRepository: ComponentsRepository;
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
    this.componentsRepository = new ComponentsRepository({ globalTraceId });
    this.archivesRepository = new ComponentArchivesRepository({
      globalTraceId,
    });
    this.session = session;
    this.s3Connector = s3Connector;
  }

  async findComponentByMoodleCourse(
    moodleCourse: MoodleCourse,
    teacherNames?: string[],
    enrolledCodigos?: string[]
  ) {
    this.logger.info(
      { courseId: moodleCourse.id, courseName: moodleCourse.fullname },
      'Matching moodle course to internal component'
    );

    const candidates: string[] = [];

    if (moodleCourse.idnumber != null) {
      candidates.push(moodleCourse.idnumber);
    }

    if (moodleCourse.shortname != null) {
      const codeMatch = DISCIPLINE_CODE_PATTERN.exec(moodleCourse.shortname);
      if (codeMatch) {
        candidates.push(codeMatch[0]);
      }
    }

    const codeMatch = DISCIPLINE_CODE_PATTERN.exec(moodleCourse.fullname);
    if (codeMatch) {
      candidates.push(codeMatch[0]);
    }

    const uniqueCandidates = [...new Set(candidates)];
    this.logger.info(
      {
        candidates: uniqueCandidates,
        hasEnrolledFilter: (enrolledCodigos?.length ?? 0) > 0,
      },
      'Extracted candidate codes from moodle course'
    );

    const teacherIds: string[] = [];
    if (teacherNames && teacherNames.length > 0) {
      for (const teacherName of teacherNames) {
        const teacherId = await findTeacher(teacherName, {
          createIfMissing: false,
        });
        if (teacherId) {
          teacherIds.push(teacherId.toString());
        }
      }
    }

    const uniqueTeacherIds = [...new Set(teacherIds)];

    this.logger.info(
      { count: uniqueTeacherIds.length, teacherIds: uniqueTeacherIds },
      'Resolved teachers for matching'
    );

    let seasonFilter =
      parseSeasonFromName(moodleCourse.fullname) ??
      parseSeasonFromName(moodleCourse.shortname ?? '');

    if (seasonFilter === null && moodleCourse.startdate !== undefined) {
      seasonFilter = findArchiveQuarter(
        new Date(moodleCourse.startdate * 1000)
      );
    }

    if (seasonFilter) {
      this.logger.info(
        { derivedSeason: `${seasonFilter.year}:${seasonFilter.quad}` },
        'Derived season from moodle course startdate'
      );
    }

    let matchedComponent: ComponentDocument | null = null;

    // Try with season filter first
    const seasonExtra = seasonFilter
      ? { quad: seasonFilter.quad, year: seasonFilter.year }
      : {};

    matchedComponent = await this.matchComponentStrategies(
      moodleCourse,
      uniqueCandidates,
      uniqueTeacherIds,
      enrolledCodigos,
      seasonExtra
    );

    // Fall back to tenant-free if no match
    if (!matchedComponent) {
      this.logger.info(
        'No match with season filter, falling back to tenant-free'
      );
      matchedComponent = await this.matchComponentStrategies(
        moodleCourse,
        uniqueCandidates,
        uniqueTeacherIds,
        enrolledCodigos
      );
    }

    if (matchedComponent) {
      await this.componentsRepository.setMoodleCourseId(
        matchedComponent._id,
        moodleCourse.id
      );

      this.logger.info(
        {
          componentDbId: matchedComponent._id,
          componentName: matchedComponent.disciplina,
          moodleCourseId: moodleCourse.id,
        },
        'Updated component with moodleCourseId'
      );

      return matchedComponent;
    }

    this.logger.warn(
      { courseName: moodleCourse.fullname, moodleCourseId: moodleCourse.id },
      'No matching component found'
    );
    return null;
  }

  private async matchComponentStrategies(
    moodleCourse: MoodleCourse,
    uniqueCandidates: string[],
    uniqueTeacherIds: string[],
    enrolledCodigos: string[] | undefined,
    extraFilter: Record<string, unknown> = {}
  ): Promise<ComponentDocument | null> {
    const findByKeywords = async (
      keywords: string[],
      extraFilterInner: Record<string, unknown> = {}
    ): Promise<ComponentDocument | null> =>
      await this.componentsRepository.findByDisciplinaKeywords(
        keywords,
        extraFilterInner
      );

    const enrolledCodigosFilter =
      enrolledCodigos && enrolledCodigos.length > 0
        ? { codigo: { $in: enrolledCodigos } }
        : {};

    const isCodeAllowed =
      enrolledCodigos && enrolledCodigos.length > 0
        ? (code: string) => enrolledCodigos.includes(code)
        : () => true;

    // Strategy 1: candidate code + teacher
    if (uniqueCandidates.length > 0) {
      const teacherFilter =
        uniqueTeacherIds.length > 0
          ? {
              $or: [
                { teoria: { $in: uniqueTeacherIds } },
                { pratica: { $in: uniqueTeacherIds } },
              ],
            }
          : {};

      for (const candidateCode of uniqueCandidates) {
        if (!isCodeAllowed(candidateCode)) {
          this.logger.info(
            { candidateCode },
            'Skipping candidate code not in enrollments'
          );
          continue;
        }

        const result = await this.componentsRepository.findByCodigo(
          candidateCode,
          { ...teacherFilter, ...extraFilter }
        );

        if (result) {
          this.logger.info(
            {
              candidateCode,
              componentDbId: result._id,
              componentName: result.disciplina,
              season: `${result.year}:${result.quad}`,
            },
            'Matched component by candidate code'
          );
          return result;
        }
      }

      // Strategy 2: candidate code only
      if (uniqueTeacherIds.length > 0) {
        for (const candidateCode of uniqueCandidates) {
          if (!isCodeAllowed(candidateCode)) {
            continue;
          }
          const result = await this.componentsRepository.findByCodigo(
            candidateCode,
            extraFilter
          );

          if (result) {
            this.logger.info(
              {
                candidateCode,
                componentDbId: result._id,
                componentName: result.disciplina,
                season: `${result.year}:${result.quad}`,
              },
              'Matched component by candidate code (no teacher)'
            );
            return result;
          }
        }
      }
    }

    // Strategy 3: disciplina keyword + teacher
    if (uniqueTeacherIds.length > 0) {
      const keywords = ArchiveEngine.extractKeywords(moodleCourse.fullname);
      this.logger.info(
        { keywords },
        'No candidate match, trying disciplina keywords'
      );

      const match = await ArchiveEngine.relaxedKeywordSearch(
        keywords,
        {
          $or: [
            { teoria: { $in: uniqueTeacherIds } },
            { pratica: { $in: uniqueTeacherIds } },
          ],
          ...extraFilter,
          ...enrolledCodigosFilter,
        },
        findByKeywords
      );

      if (match) {
        this.logger.info(
          {
            componentDbId: match.component._id,
            componentName: match.component.disciplina,
            keywords: match.keywordsUsed,
            season: `${match.component.year}:${match.component.quad}`,
          },
          'Matched component by disciplina keywords'
        );
        return match.component;
      }
    }

    // Strategy 4: disciplina keyword only
    const hasNarrowingSignal =
      uniqueCandidates.length > 0 ||
      uniqueTeacherIds.length > 0 ||
      enrolledCodigosFilter.codigo !== undefined;
    if (hasNarrowingSignal) {
      const keywords = ArchiveEngine.extractKeywords(moodleCourse.fullname);

      const match = await ArchiveEngine.relaxedKeywordSearch(
        keywords,
        { ...extraFilter, ...enrolledCodigosFilter },
        findByKeywords
      );

      if (match) {
        this.logger.info(
          {
            componentDbId: match.component._id,
            componentName: match.component.disciplina,
            keywords: match.keywordsUsed,
            season: `${match.component.year}:${match.component.quad}`,
          },
          'Matched component by disciplina keywords (no teacher)'
        );
        return match.component;
      }
    }

    return null;
  }

  private static extractKeywords(fullname: string): string[] {
    const words = fullname
      .toLowerCase()
      .replaceAll(/&[a-z]+;|&#\d+;/gu, ' ')
      .replaceAll(/(\p{L})(\d)/gu, '$1 $2')
      .replaceAll(/(\d)(\p{L})/gu, '$1 $2')
      .split(/[^\p{L}\p{N}]+/u);

    const keywords: string[] = [];
    for (const word of words) {
      if (word.length <= 3 || /\d/u.test(word) || NOISE_KEYWORDS.has(word)) {
        continue;
      }
      keywords.push(word);
    }

    return keywords.slice(0, MAX_KEYWORDS);
  }

  private static async relaxedKeywordSearch(
    keywords: string[],
    extraFilter: Record<string, unknown>,
    finder: (
      subset: string[],
      filter: Record<string, unknown>
    ) => Promise<ComponentDocument | null>
  ): Promise<{ component: ComponentDocument; keywordsUsed: string[] } | null> {
    const cleanKeywords = keywords.filter(
      (w) => w.length > 3 && !/\d/u.test(w)
    );
    if (cleanKeywords.length === 0) {
      return null;
    }

    for (let count = cleanKeywords.length; count >= 1; count -= 1) {
      for (let start = 0; start + count <= cleanKeywords.length; start += 1) {
        const subset = cleanKeywords.slice(start, start + count);
        const result = await finder(subset, extraFilter);
        if (result) {
          return { component: result, keywordsUsed: subset };
        }
      }
    }

    return null;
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
    componentId?: string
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

    const freshLinks = new Map<string, string>();

    if (componentId !== undefined) {
      const freshArchives = await this.archivesRepository.findFreshForComponent(
        componentId,
        ARCHIVE_RECHECK_TTL_MS
      );

      for (const archive of freshArchives) {
        if (archive.source_url !== undefined) {
          freshLinks.set(archive.source_url, archive.original_url);
        }
      }
    }

    const validatedLinks: Array<{
      isFresh: boolean;
      name: string;
      sourceUrl: string;
      url: string;
    }> = [];
    const linksToValidate: Array<{ href: string; name: string }> = [];

    for (const candidate of potentialLinks) {
      const storedUrl = freshLinks.get(candidate.href);

      if (storedUrl !== undefined) {
        validatedLinks.push({
          isFresh: true,
          name: candidate.name,
          sourceUrl: candidate.href,
          url: storedUrl,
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

    if (download.contentLength === undefined) {
      const buffer = await this.readStreamWithLimit(
        download.stream,
        MAX_BUFFERED_PDF_BYTES
      );

      await s3Connector.upload(bucket, s3Key, buffer, buffer.byteLength);

      return {
        checksum: createHash('sha256').update(buffer).digest('hex'),
        pdfName: sanitizedFilename,
        s3Key,
      };
    }

    const hash = createHash('sha256');

    async function* hashChunks(source: AsyncIterable<Buffer>) {
      for await (const chunk of source) {
        hash.update(chunk);
        yield chunk;
      }
    }

    const hashingStream = Readable.from(hashChunks(download.stream));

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

  private async readStreamWithLimit(
    stream: Readable,
    maxBytes: number
  ): Promise<Buffer> {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    try {
      for await (const chunk of stream) {
        const bufferChunk = Buffer.isBuffer(chunk)
          ? chunk
          : Buffer.from(chunk as Uint8Array);

        totalBytes += bufferChunk.byteLength;

        if (totalBytes > maxBytes) {
          this.logger.warn(
            { maxBytes, totalBytes },
            'Archive exceeds the buffer limit'
          );
          throw new ArchiveFileTooLarge(maxBytes);
        }

        chunks.push(bufferChunk);
      }
    } finally {
      stream.destroy();
    }

    return Buffer.concat(chunks);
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
