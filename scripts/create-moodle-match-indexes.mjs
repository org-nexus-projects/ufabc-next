import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(
  new URL('../tools/mongodb-mcp/package.json', import.meta.url)
);
const { mongo } = require('mongoose');

const DATABASE = 'ufabc-matricula';

const INDEXES = [
  {
    collection: 'moodle_course_matches',
    key: { moodleCourseId: 1, season: 1 },
    name: 'MoodleCourseMatchCourseSeasonIndex',
    options: { unique: true },
  },
  {
    collection: 'subjects',
    key: { alias: 1 },
    name: 'alias_1',
    options: {},
  },
];

function readConnectionUrl() {
  const fromEnv =
    process.env.MONGODB_CONNECTION_URL ??
    process.env.PROD_URI ??
    process.env.MONGODB_MCP_URL;
  if (fromEnv) {
    return fromEnv;
  }

  const envFile = readFileSync(
    new URL('../tools/mongodb-mcp/.env.live', import.meta.url),
    'utf8'
  );
  const keys = ['MONGODB_CONNECTION_URL', 'MONGODB_MCP_URL'];

  for (const key of keys) {
    const line = envFile
      .split('\n')
      .find((entry) => entry.startsWith(`${key}=`));
    if (line) {
      return line.slice(key.length + 1).replace(/^"|"$/g, '');
    }
  }

  throw new Error('No MongoDB connection URL found (env or .env.live)');
}

const shouldApply = process.argv.includes('--apply');
const client = new mongo.MongoClient(readConnectionUrl(), {
  serverSelectionTimeoutMS: 15_000,
});

try {
  await client.connect();
  const database = client.db(DATABASE);

  for (const entry of INDEXES) {
    const collection = database.collection(entry.collection);
    const existing = await collection.indexes().catch(() => []);
    const alreadyThere = existing.some((index) => index.name === entry.name);

    if (alreadyThere) {
      console.log(`[ok] ${entry.collection}.${entry.name}`);
      continue;
    }

    console.log(
      `[${shouldApply ? 'apply' : 'plan'}] ${entry.collection}.${entry.name} ${JSON.stringify(entry.key)}`
    );

    if (shouldApply) {
      await collection.createIndex(entry.key, {
        ...entry.options,
        name: entry.name,
      });
    }
  }

  console.log(`apply=${shouldApply}`);
} finally {
  await client.close();
}
