import { UnrecoverableError } from 'bullmq';

import { ExtractorConnector } from '@/connectors/extractor.js';
import { StorageConnector } from '@/connectors/storage-connector.js';
import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import { ARCHIVE_PRESIGNED_URL_TTL_SECONDS } from '@/constants.js';
import { ComponentArchivesRepository } from '@/repositories/component-archives-repository.js';
import { ComponentPlansRepository } from '@/repositories/component-plans-repository.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import { extractionSchema } from '@/schemas/v2/extractor.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class ArchiveExtractionService extends BaseService {
  private readonly extractorConnector: ExtractorConnector;
  private readonly ufabcParserConnector: UfabcParserConnector;
  private readonly storageConnector: StorageConnector;
  private readonly componentArchiveRepository: ComponentArchivesRepository;
  private readonly componentRepository: ComponentsRepository;
  private readonly componentPlansRepository: ComponentPlansRepository;

  constructor(context: AppContext) {
    super(context);
    this.storageConnector = new StorageConnector(context);
    this.extractorConnector = new ExtractorConnector(context);
    this.ufabcParserConnector = new UfabcParserConnector(context);
    this.componentArchiveRepository = new ComponentArchivesRepository(context);
    this.componentRepository = new ComponentsRepository(context);
    this.componentPlansRepository = new ComponentPlansRepository(context);
  }

  async extractArchive(archiveId: string) {
    const archive = await this.componentArchiveRepository.findById(archiveId);

    if (
      !archive ||
      archive.source !== 'cmcc' ||
      archive.status !== 'stored' ||
      archive.s3_key == null
    ) {
      throw new UnrecoverableError(
        `Archive ${archiveId} is not a stored cmcc archive`
      );
    }

    const component = await this.componentRepository.findLeanById(
      archive.component
    );

    if (!component) {
      throw new UnrecoverableError(
        `Component ${archive.component.toString()} of archive ${archiveId} not found`
      );
    }

    const [parserComponent] =
      await this.ufabcParserConnector.getComponentByClassroomCode(
        component.season,
        component.uf_cod_turma
      );

    if (!parserComponent) {
      throw new UnrecoverableError(
        `ufabc-parser has no component ${component.uf_cod_turma} for season ${component.season}`
      );
    }

    const fileURL = await this.storageConnector.getPresignedUrl(
      archive.s3_key,
      ARCHIVE_PRESIGNED_URL_TTL_SECONDS
    );
    const extraction = await this.extractorConnector.extractArchive(fileURL);
    const validatedExtraction = extractionSchema.parse(extraction);

    const schedule = [];
    for (const item of validatedExtraction.schedule) {
      schedule.push({ date: item.date, lesson: item.lesson });
    }

    const timetable = [];
    for (const slot of parserComponent.timetable) {
      timetable.push(slot.unparsed);
    }

    await this.componentPlansRepository.upsertByArchive(archive._id, {
      component: component._id,
      planning: validatedExtraction.planning,
      schedule,
      timetable,
    });

    this.logger.info(
      { archiveId, scheduleItems: validatedExtraction.schedule.length },
      'archive extraction stored'
    );

    return { archiveId, scheduleItems: validatedExtraction.schedule.length };
  }
}
