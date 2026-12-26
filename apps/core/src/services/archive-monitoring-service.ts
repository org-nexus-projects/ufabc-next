import { S3Connector } from '@/connectors/s3-connector.js';
import { ARCHIVE_DOWNLOAD_TTL_SECONDS } from '@/constants.js';
import { ArchiveNotFound } from '@/errors/custom-errors.js';
import { ComponentArchiveMapper } from '@/mappers/component-archive-mapper.js';
import { ComponentArchivesRepository } from '@/repositories/component-archives-repository.js';
import type { ArchiveListQuery } from '@/schemas/v2/archives.js';
import { appConfig } from '@/utils/app-config.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class ArchiveMonitoringService extends BaseService {
  private readonly archiveMapper = new ComponentArchiveMapper();
  private readonly archivesRepository: ComponentArchivesRepository;
  private readonly bucket: string;
  private readonly storageConnector: S3Connector;

  constructor(context: AppContext) {
    super(context);
    this.bucket = appConfig.get().AWS_BUCKET;
    this.storageConnector = new S3Connector(context);
    this.archivesRepository = new ComponentArchivesRepository(context);
  }

  async listArchives(filter: ArchiveListQuery) {
    const { items, total } = await this.archivesRepository.findPage(filter);

    return this.archiveMapper.toPageResponse(items, {
      limit: filter.limit,
      page: filter.page,
      total,
    });
  }

  async createDownloadUrl(archiveId: string) {
    const archive = await this.archivesRepository.findById(archiveId);

    if (!archive || archive.status !== 'stored' || archive.s3_key == null) {
      throw new ArchiveNotFound();
    }

    const url = await this.storageConnector.getPresignedUrl(
      this.bucket,
      archive.s3_key,
      ARCHIVE_DOWNLOAD_TTL_SECONDS
    );

    return this.archiveMapper.toDownloadResponse(archive, {
      expiresInSeconds: ARCHIVE_DOWNLOAD_TTL_SECONDS,
      url,
    });
  }
}
