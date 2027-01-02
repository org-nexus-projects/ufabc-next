import { StorageConnector } from '@/connectors/storage-connector.js';
import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import type { SyncFilesParams } from '@/connectors/ufabc-parser.js';
import { ComponentNotFound } from '@/errors/custom-errors.js';
import { ComponentArchivesRepository } from '@/repositories/component-archives-repository.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import type { ComponentFileStatusChange } from '@/schemas/ufabc-parser-webhook.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class ComponentArchivesService extends BaseService {
  private readonly componentArchivesRepository: ComponentArchivesRepository;
  private readonly componentsRepository: ComponentsRepository;
  private readonly storageConnector: StorageConnector;
  private readonly ufabcParserConnector: UfabcParserConnector;

  constructor(context: AppContext) {
    super(context);
    this.componentArchivesRepository = new ComponentArchivesRepository(context);
    this.componentsRepository = new ComponentsRepository(context);
    this.storageConnector = new StorageConnector(context);
    this.ufabcParserConnector = new UfabcParserConnector(context);
  }

  async requestSync(params: SyncFilesParams) {
    await this.ufabcParserConnector.syncComponentFiles(params);
  }

  async applyStatusChange(change: ComponentFileStatusChange) {
    if (change.data.status === 'stored') {
      return await this.storeFile(change);
    }

    const archive = await this.componentArchivesRepository.markFileDeleted(
      change.componentFileKey,
      {
        occurredAt: new Date(change.occurredAt),
        reason: change.data.reason ?? change.data.status,
      }
    );

    return { applied: archive !== null };
  }

  private async storeFile({
    componentFileKey,
    data,
    occurredAt,
  }: ComponentFileStatusChange) {
    const componentId = await this.findComponentId(data);

    const savedArchive =
      (await this.componentArchivesRepository.findByExternalKey(
        componentFileKey
      )) ??
      (await this.componentArchivesRepository.findUnlinkedByChecksum(
        componentId,
        data.checksum
      ));

    const archive =
      savedArchive ??
      (await this.componentArchivesRepository.findOrCreateForProcessing(
        componentId,
        data.fileUrl,
        data.origin,
        data.linkUrl
      ));

    let s3Key = archive.s3_key;

    if (!s3Key || archive.checksum !== data.checksum) {
      const fileName = data.name.replaceAll(/[^\p{L}\p{N}._-]+/gu, '_');
      s3Key = `/archives/${componentId}/${componentFileKey}/${fileName}`;

      const file = await this.ufabcParserConnector.downloadComponentFile(
        data.componentKey,
        componentFileKey
      );

      await this.storageConnector.upload({
        body: file.stream,
        contentLength: file.contentLength,
        key: s3Key,
      });
    }

    const storedArchive = await this.componentArchivesRepository.markFileStored(
      archive._id,
      {
        checksum: data.checksum,
        externalKey: componentFileKey,
        fileName: data.name,
        occurredAt: new Date(occurredAt),
        s3Key,
      }
    );

    return { applied: storedArchive !== null };
  }

  private async findComponentId(data: ComponentFileStatusChange['data']) {
    const component =
      (await this.componentsRepository.findLatestLeanByOriginKey(
        data.componentKey
      )) ??
      (await this.componentsRepository.findLeanByClassroomCode(
        data.season ?? '',
        data.ufClassroomCode
      ));

    if (!component) {
      throw new ComponentNotFound(data.componentKey);
    }

    return component._id.toString();
  }
}
