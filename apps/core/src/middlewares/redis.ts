import type { FastifyInstance } from 'fastify';
import { fastifyRedis } from '@fastify/redis';
import { fastifyPlugin as fp } from 'fastify-plugin';

import { RedisConnector, setRedisClient } from '@/connectors/redis.js';
import { AppContext } from '@/utils/context.js';

declare module 'fastify' {
  // oxlint-disable-next-line typescript/consistent-type-definitions
  export interface FastifyRequest {
    acquireLock: (key: string, ttl: string) => Promise<boolean>;
    releaseLock: (key: string) => Promise<boolean>;
    redisService: RedisConnector;
  }
}

export default fp(
  async (app: FastifyInstance) => {
    await app.register(fastifyRedis, {
      closeClient: true,
      url: app.config.REDIS_CONNECTION_URL,
    });

    setRedisClient(app.redis);

    const redisConnector = new RedisConnector(new AppContext());

    app.decorateRequest(
      'acquireLock',
      async (key: string, ttl: string) =>
        await redisConnector.acquireLock(key, ttl)
    );
    app.decorateRequest(
      'releaseLock',
      async (key: string) => await redisConnector.releaseLock(key)
    );
    app.decorateRequest('redisService', {
      getter: () => redisConnector,
    });

    app.log.info('[REDIS] Redis available at app.redis');
  },
  { name: 'redis' }
);
