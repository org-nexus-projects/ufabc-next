import { createReadStream } from 'node:fs';
import { stat, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { monitorEventLoopDelay, type IntervalHistogram } from 'node:perf_hooks';
import { writeHeapSnapshot } from 'node:v8';

import type { Mongoose } from 'mongoose';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import { Config } from '@/config.js';
import { StorageConnector } from '@/connectors/storage-connector.js';
import {
  BYTES_PER_MB,
  NANOSECONDS_PER_MS,
  SNAPSHOT_URL_TTL_SECONDS,
} from '@/constants.js';
import type { AppContext } from '@/utils/context.js';
import { logger } from '@/utils/logger.js';

type MemorySample = {
  rssMB: number;
  heapUsedMB: number;
  heapTotalMB: number;
  externalMB: number;
  arrayBuffersMB: number;
  eventLoopDelayMeanMs: number;
  eventLoopDelayMaxMs: number;
  mongooseReadyState: number;
  redisStatus: string;
  activeResourceCount: number;
  activeResourcesByType: Record<string, number>;
};

type ThresholdContext = {
  rssMB: number;
  thresholdMB: number;
  snapshotUrl: string | null;
};

type SystemServiceOptions = {
  mongoose: Mongoose;
  redis: Redis;
};

export class SystemService {
  private readonly mongoose: Mongoose;
  private readonly redis: Redis;
  private readonly storageConnector: StorageConnector;
  private readonly logger: Logger;
  private readonly eventLoopDelayHistogram: IntervalHistogram;
  private sampleIntervalHandle: NodeJS.Timeout | undefined;
  private lastSnapshotAt = 0;
  private lastThresholdContext: ThresholdContext | null = null;

  constructor(context: AppContext, options: SystemServiceOptions) {
    this.mongoose = options.mongoose;
    this.redis = options.redis;
    this.storageConnector = new StorageConnector(context);
    this.logger = logger.child({
      component: this.constructor.name,
      globalTraceId: context.globalTraceId,
      module: 'memory-monitor',
    });
    this.eventLoopDelayHistogram = monitorEventLoopDelay({ resolution: 20 });
  }

  startMemoryMonitor() {
    this.eventLoopDelayHistogram.enable();
    const intervalMs = Config.MEMORY_SAMPLE_INTERVAL_SECONDS * 1000;
    this.sampleIntervalHandle = setInterval(
      () => this.sampleMemory(),
      intervalMs
    );
    this.sampleIntervalHandle.unref();
    this.logger.info(
      {
        intervalSeconds: Config.MEMORY_SAMPLE_INTERVAL_SECONDS,
        thresholdMB: Config.MEMORY_SNAPSHOT_THRESHOLD_MB,
      },
      'Memory monitor started'
    );
  }

  stopMemoryMonitor() {
    if (this.sampleIntervalHandle) {
      clearInterval(this.sampleIntervalHandle);
      this.sampleIntervalHandle = undefined;
    }
    this.eventLoopDelayHistogram.disable();
  }

  getLastThresholdContext() {
    return this.lastThresholdContext;
  }

  private toMB(bytes: number) {
    return Math.round((bytes / BYTES_PER_MB) * 100) / 100;
  }

  private getActiveResourceStats() {
    const activeResourceTypes = process.getActiveResourcesInfo();
    const countByType: Record<string, number> = {};
    for (const resourceType of activeResourceTypes) {
      const currentCount = countByType[resourceType] ?? 0;
      countByType[resourceType] = currentCount + 1;
    }

    return {
      activeResourceCount: activeResourceTypes.length,
      activeResourcesByType: countByType,
    };
  }

  private sampleMemory() {
    const memoryUsage = process.memoryUsage();
    const eventLoopDelayMeanMs =
      this.eventLoopDelayHistogram.mean / NANOSECONDS_PER_MS;
    const eventLoopDelayMaxMs =
      this.eventLoopDelayHistogram.max / NANOSECONDS_PER_MS;
    this.eventLoopDelayHistogram.reset();

    const sample: MemorySample = {
      rssMB: this.toMB(memoryUsage.rss),
      heapUsedMB: this.toMB(memoryUsage.heapUsed),
      heapTotalMB: this.toMB(memoryUsage.heapTotal),
      externalMB: this.toMB(memoryUsage.external),
      arrayBuffersMB: this.toMB(memoryUsage.arrayBuffers),
      eventLoopDelayMeanMs,
      eventLoopDelayMaxMs,
      mongooseReadyState: this.mongoose.connection.readyState,
      redisStatus: this.redis.status,
      ...this.getActiveResourceStats(),
    };

    this.logger.info(
      { event: 'memory.sample', ...sample },
      'Memory usage sample'
    );

    const cooldownMs = Config.MEMORY_SNAPSHOT_COOLDOWN_MINUTES * 60_000;
    const isAboveThreshold = sample.rssMB > Config.MEMORY_SNAPSHOT_THRESHOLD_MB;
    const isCooldownElapsed = Date.now() - this.lastSnapshotAt > cooldownMs;

    if (isAboveThreshold && isCooldownElapsed) {
      this.lastSnapshotAt = Date.now();
      this.handleMemoryThresholdExceeded({
        ...sample,
        thresholdMB: Config.MEMORY_SNAPSHOT_THRESHOLD_MB,
      }).catch((error) => {
        this.logger.error(
          { err: error },
          'Failed to handle memory threshold exceeded'
        );
      });
    }
  }

  private async handleMemoryThresholdExceeded(
    context: MemorySample & { thresholdMB: number }
  ) {
    const snapshotUrl = await this.captureAndUploadHeapSnapshot();

    this.lastThresholdContext = {
      rssMB: context.rssMB,
      thresholdMB: context.thresholdMB,
      snapshotUrl,
    };

    this.logger.error(
      {
        event: 'memory.threshold_exceeded',
        ...context,
        snapshotUrl,
      },
      `Memory usage exceeded ${context.thresholdMB}MB threshold`
    );
  }

  private async captureAndUploadHeapSnapshot() {
    const snapshotFilename = `heap-${process.pid}-${Date.now()}.heapsnapshot`;
    const snapshotPath = join(tmpdir(), snapshotFilename);

    try {
      writeHeapSnapshot(snapshotPath);

      const snapshotStats = await stat(snapshotPath);
      const s3Key = `heap-snapshots/${snapshotFilename}`;

      await this.storageConnector.upload({
        key: s3Key,
        body: createReadStream(snapshotPath),
        contentLength: snapshotStats.size,
      });

      return await this.storageConnector.getPresignedUrl(
        s3Key,
        SNAPSHOT_URL_TTL_SECONDS
      );
    } catch (error) {
      this.logger.error(
        { err: error },
        'Failed to capture or upload heap snapshot'
      );
      return null;
    } finally {
      await unlink(snapshotPath).catch(() => {});
    }
  }
}
