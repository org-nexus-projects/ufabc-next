import { S3Client, CreateBucketCommand } from '@aws-sdk/client-s3';
import { LocalstackContainer } from '@testcontainers/localstack';
import { MongoDBContainer } from '@testcontainers/mongodb';
import { RedisContainer } from '@testcontainers/redis';

export async function createTestContainers() {
  const mongo = await new MongoDBContainer('mongo:6').withReuse().start();
  const redis = await new RedisContainer('redis:7-alpine').withReuse().start();
  const localstack = await new LocalstackContainer(
    'localstack/localstack:3.0'
  )
    .withReuse()
    .start();

  return {
    mongoUri: mongo.getConnectionString(),
    redisUri: redis.getConnectionUrl(),
    localstackUri: localstack.getConnectionUri(),
  };
}

export async function startLocalstack() {
  const localstack = await new LocalstackContainer('localstack/localstack:3.0')
    .withReuse()
    .start();
  const url = `http://${localstack.getHost()}:${localstack.getMappedPort(4566)}`;

  const s3 = new S3Client({
    endpoint: url,
    region: 'us-east-1',
    credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
    forcePathStyle: true,
  });
  await s3.send(new CreateBucketCommand({ Bucket: 'ufabc-next' }));

  return {
    url,
    stop: async () => {
      await localstack.stop();
    },
  };
}

export async function startTestStack({
  localstackUrl,
}: {
  localstackUrl: string;
}) {
  const [mongo, redis] = await Promise.all([
    new MongoDBContainer('mongo:6').withReuse().start(),
    new RedisContainer('redis:7-alpine')
      .withPassword('qj6wGxXINcQyWXdN')
      .withReuse()
      .start(),
  ]);

  return {
    config: {
      MONGODB_CONNECTION_URL: `${mongo.getConnectionString()}?directConnection=true`,
      REDIS_CONNECTION_URL: `redis://default:${redis.getPassword()}@${redis.getHost()}:${redis.getMappedPort(6379)}`,
      LOCALSTACK_ENDPOINT: localstackUrl,
      AWS_REGION: 'us-east-1',
      AWS_ACCESS_KEY_ID: 'test',
      AWS_SECRET_ACCESS_KEY: 'test',
      USE_LOCALSTACK: true,
      AWS_BUCKET: 'ufabc-next',
    },
    stop: async () => {
      await Promise.all([mongo.stop(), redis.stop()]);
    },
  };
}

export type TestStack = Awaited<ReturnType<typeof startTestStack>>;
