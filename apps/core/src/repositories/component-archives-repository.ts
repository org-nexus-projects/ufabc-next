import type { Types, UpdateQuery } from 'mongoose';

import { ARCHIVE_MAX_FAILURE_EVENTS } from '@/constants.js';
import { ComponentArchiveModel } from '@/models/ComponentArchive.js';
import type { ComponentArchive } from '@/models/ComponentArchive.js';
import type { ArchiveListQuery } from '@/schemas/archives.js';
import { escapeRegex } from '@/utils/escape-regex.js';

import { BaseRepository } from './base-repository.js';

export type LeanComponentArchive = ComponentArchive & {
  _id: Types.ObjectId;
  createdAt: Date;
};

export type ArchiveComponentSummary = {
  _id: Types.ObjectId;
  codigo: string;
  disciplina: string;
  season: string;
  turma: string;
  turno: string;
};

export type LeanPopulatedArchive = Omit<LeanComponentArchive, 'component'> & {
  component: ArchiveComponentSummary | null;
};

type FailureCountRow = {
  failureCount: number;
};

export class ComponentArchivesRepository extends BaseRepository {
  async findPage({ limit, page, q, source, status }: ArchiveListQuery) {
    this.logger.debug(
      { hasSearch: Boolean(q), limit, page, source, status },
      'Listing archives page'
    );

    const filter: Record<string, unknown> = { status: { $ne: 'deleted' } };
    if (q) {
      filter.file_name = { $options: 'i', $regex: escapeRegex(q) };
    }
    if (source) {
      filter.source = source;
    }
    if (status) {
      filter.status = status;
    }

    const items = await ComponentArchiveModel.find(filter)
      .populate<{ component: ArchiveComponentSummary | null }>(
        'component',
        'disciplina codigo turma turno season'
      )
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<LeanPopulatedArchive[]>();
    const total = await ComponentArchiveModel.countDocuments(filter);

    return { items, total };
  }

  async findById(archiveId: string) {
    this.logger.debug({ archiveId }, 'Finding archive by id');

    return await ComponentArchiveModel.findById(archiveId);
  }

  async findByFileKey(componentFileKey: string) {
    this.logger.debug({ componentFileKey }, 'Finding archive by file key');

    return await ComponentArchiveModel.findOne({
      component_file_key: componentFileKey,
    });
  }

  async findUnlinkedByChecksum(componentId: string, checksum: string) {
    this.logger.debug({ checksum, componentId }, 'Finding unlinked archive');

    return await ComponentArchiveModel.findOne({
      checksum,
      component: componentId,
      component_file_key: null,
      source: 'moodle',
    });
  }

  async findOrCreateForProcessing(
    componentId: string,
    originalUrl: string,
    source: 'moodle' | 'cmcc' = 'moodle',
    sourceUrl?: string
  ) {
    this.logger.debug(
      { componentId, originalUrl, sourceUrl },
      'Finding or creating archive'
    );

    const update: UpdateQuery<ComponentArchive> = {
      $setOnInsert: {
        component: componentId,
        original_url: originalUrl,
        source,
        status: 'created',
        timeline: [{ status: 'created' }],
      },
    };

    if (sourceUrl !== undefined) {
      update.$set = { source_url: sourceUrl };
    }

    return await ComponentArchiveModel.findOneAndUpdate(
      { component: componentId, original_url: originalUrl },
      update,
      { new: true, upsert: true }
    );
  }

  async countFailureEvents(archiveId: Types.ObjectId): Promise<number> {
    this.logger.debug({ archiveId }, 'Counting archive failure events');

    const rows = await ComponentArchiveModel.aggregate<FailureCountRow>([
      { $match: { _id: archiveId } },
      {
        $project: {
          failureCount: {
            $size: {
              $filter: {
                as: 'event',
                cond: { $eq: ['$$event.status', 'failed'] },
                input: '$timeline',
              },
            },
          },
        },
      },
    ]);

    if (rows.length === 0) {
      return 0;
    }

    return rows[0].failureCount;
  }

  async markStored(
    archiveId: Types.ObjectId,
    stored: {
      checksum: string;
      fileName: string;
      s3Key: string;
    }
  ): Promise<void> {
    this.logger.debug(
      { archiveId, s3Key: stored.s3Key },
      'Marking archive stored'
    );

    await ComponentArchiveModel.findByIdAndUpdate(archiveId, {
      $push: {
        timeline: { status: 'stored' },
      },
      $set: {
        checksum: stored.checksum,
        file_name: stored.fileName,
        last_checked_at: new Date(),
        s3_key: stored.s3Key,
        status: 'stored',
      },
    });
  }

  async markFileStored(
    archiveId: Types.ObjectId,
    file: {
      checksum: string;
      componentFileKey: string;
      fileName: string;
      occurredAt: Date;
      s3Key: string;
    }
  ) {
    this.logger.debug(
      { archiveId, componentFileKey: file.componentFileKey },
      'Marking component file stored'
    );

    return await ComponentArchiveModel.findOneAndUpdate(
      {
        $or: [
          { component_file_key: { $ne: file.componentFileKey } },
          { last_event_at: null },
          { last_event_at: { $lte: file.occurredAt } },
        ],
        _id: archiveId,
      },
      {
        $push: { timeline: { status: 'stored' } },
        $set: {
          checksum: file.checksum,
          component_file_key: file.componentFileKey,
          file_name: file.fileName,
          last_checked_at: new Date(),
          last_event_at: file.occurredAt,
          s3_key: file.s3Key,
          status: 'stored',
        },
      }
    );
  }

  async markFileDeleted(
    componentFileKey: string,
    { occurredAt, reason }: { occurredAt: Date; reason: string }
  ) {
    this.logger.debug(
      { componentFileKey, reason },
      'Marking component file deleted'
    );

    return await ComponentArchiveModel.findOneAndUpdate(
      {
        component_file_key: componentFileKey,
        last_event_at: { $lte: occurredAt },
      },
      {
        $push: { timeline: { metadata: { reason }, status: 'deleted' } },
        $set: { last_event_at: occurredAt, status: 'deleted' },
      }
    );
  }

  async markFailed(
    archiveId: Types.ObjectId,
    metadata: Record<string, unknown>
  ): Promise<boolean> {
    this.logger.debug({ archiveId, metadata }, 'Marking archive failed');

    const failureCount = await this.countFailureEvents(archiveId);

    if (failureCount >= ARCHIVE_MAX_FAILURE_EVENTS) {
      this.logger.warn(
        { archiveId, failureCount },
        'Archive reached the failure event cap, skipping record'
      );
      return false;
    }

    const updated = await ComponentArchiveModel.findOneAndUpdate(
      {
        _id: archiveId,
        s3_key: { $in: [null, ''] },
        status: { $ne: 'stored' },
      },
      {
        $push: {
          timeline: { metadata, status: 'failed' },
        },
        $set: { status: 'failed' },
      }
    );

    if (!updated) {
      this.logger.warn(
        { archiveId },
        'Archive already has a stored file, keeping it stored'
      );
      return false;
    }

    return true;
  }
}
