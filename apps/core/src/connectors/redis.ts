import { Redis } from 'ioredis';
import ms from 'ms';
import type { Logger } from 'pino';

import { Config } from '@/config.js';
import { HTTP_REDIS_KEY_PREFIX } from '@/constants.js';
import type { AppContext } from '@/utils/context.js';
import { logger } from '@/utils/logger.js';

let sharedClient: Redis | null = null;

export function setRedisClient(client: Redis) {
  sharedClient = client;
}

function getSharedClient(): Redis {
  sharedClient ??= new Redis(Config.REDIS_CONNECTION_URL);
  return sharedClient;
}

export class RedisConnector {
  private readonly logger: Logger;

  constructor(context: AppContext) {
    this.logger = logger.child({
      component: 'RedisConnector',
      globalTraceId: context.globalTraceId,
      module: 'connectors',
    });
  }

  async getJSON<T>(key: string): Promise<T | null> {
    const fullKey = RedisConnector.buildKey(key);
    const serializedValue = await getSharedClient().get(fullKey);

    if (serializedValue === null || serializedValue === '') {
      return null;
    }

    this.logger.debug({ key }, 'Redis JSON read');
    return JSON.parse(serializedValue) as T;
  }

  async setJSON(key: string, value: unknown, ttl?: string) {
    const fullKey = RedisConnector.buildKey(key);
    const serializedValue = JSON.stringify(value);

    if (ttl !== undefined && ttl.length > 0) {
      return await getSharedClient().set(
        fullKey,
        serializedValue,
        'PX',
        ms(ttl)
      );
    }

    return await getSharedClient().set(fullKey, serializedValue);
  }

  async acquireLock(key: string, ttl: string) {
    const lockKey = RedisConnector.buildKey(`lock:${key}`);
    const result = await getSharedClient().set(
      lockKey,
      new Date().toISOString(),
      'PX',
      ms(ttl),
      'NX'
    );

    return result === 'OK';
  }

  async releaseLock(key: string) {
    const lockKey = RedisConnector.buildKey(`lock:${key}`);
    const result = await getSharedClient().del(lockKey);
    return result === 1;
  }

  private static buildKey(key: string) {
    return `${HTTP_REDIS_KEY_PREFIX}:${key}`;
  }
}
