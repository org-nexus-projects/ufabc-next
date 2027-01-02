import { createHash } from 'node:crypto';
import { buffer } from 'node:stream/consumers';

import { currentQuad } from '@next/utils';

import { CmccConnector } from '@/connectors/cmcc.js';
import { QueueConnector } from '@/connectors/queue-connector.js';
import { StorageConnector } from '@/connectors/storage-connector.js';
import { JOB_NAMES, MAX_CMCC_PLAN_BYTES } from '@/constants.js';
import { ComponentArchivesRepository } from '@/repositories/component-archives-repository.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import type { AppContext } from '@/utils/context.js';
import { limitStream } from '@/utils/limit-stream.js';

import { BaseService } from './base-service.js';

export type CmccPlanTarget = {
  componentId: string;
  url: string;
};

export class CmccPlansService extends BaseService {
  private readonly cmccConnector: CmccConnector;
  private readonly storageConnector: StorageConnector;
  private readonly archiveRepository: ComponentArchivesRepository;
  private readonly componentRepository: ComponentsRepository;
  private readonly context: AppContext;
  private readonly season: string;

  constructor(context: AppContext) {
    super(context);
    this.context = context;
    this.cmccConnector = new CmccConnector(context);
    this.storageConnector = new StorageConnector(context);
    this.archiveRepository = new ComponentArchivesRepository(context);
    this.componentRepository = new ComponentsRepository(context);
    this.season = currentQuad();
  }

  async dispatchPlansToProcess() {
    const targets = await this.findPlansToProcess();
    const queueConnector = new QueueConnector(this.context);

    for (const target of targets) {
      await queueConnector.dispatch(JOB_NAMES.CMCC_PLAN, target);
    }

    return { dispatched: targets.length };
  }

  async findPlansToProcess() {
    const plans = await this.cmccConnector.listPlans(this.season);

    const targets: CmccPlanTarget[] = [];
    let unmatched = 0;
    for (const plan of plans) {
      const component = await this.componentRepository.findLeanByClassroomCode(
        this.season,
        plan.classroomCode
      );
      if (!component) {
        unmatched += 1;
        continue;
      }
      targets.push({ componentId: component._id.toString(), url: plan.url });
    }

    this.logger.info(
      { matched: targets.length, season: this.season, unmatched },
      'cmcc plans matched to components'
    );

    return targets;
  }

  async processPlan({ componentId, url }: CmccPlanTarget) {
    const archive = await this.archiveRepository.findOrCreateForProcessing(
      componentId,
      url,
      'cmcc'
    );
    const alreadyStored = archive.status === 'stored';

    try {
      const { stream } = await this.cmccConnector.downloadPlan(url);
      const fileBuffer = await buffer(limitStream(stream, MAX_CMCC_PLAN_BYTES));
      const checksum = createHash('sha256').update(fileBuffer).digest('hex');

      if (archive.checksum === checksum) {
        return { archiveId: archive._id, changed: false };
      }

      const fileName = decodeURIComponent(url.split('/').at(-1) ?? 'plan.pdf');
      const storageKey = `/archives/${componentId}/${fileName}`;

      await this.storageConnector.upload({ key: storageKey, body: fileBuffer });
      await this.archiveRepository.markStored(archive._id, {
        checksum,
        fileName,
        s3Key: storageKey,
      });

      const queueConnector = new QueueConnector(this.context);
      await queueConnector.dispatch(JOB_NAMES.ARCHIVE_EXTRACTION, {
        archiveId: archive._id.toString(),
      });

      return { archiveId: archive._id, changed: true };
    } catch (error) {
      if (!alreadyStored) {
        await this.archiveRepository.markFailed(archive._id, {
          error: String(error),
        });
      }
      throw error;
    }
  }
}
