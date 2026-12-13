import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(
  new URL('../tools/mongodb-mcp/package.json', import.meta.url)
);
const { mongo } = require('mongoose');

const CURATED_ALIASES = [
  {
    alias: 'FVV',
    subjectNames: ['funções de uma variável'],
  },
  {
    alias: 'CSM',
    subjectNames: ['ciência dos materiais'],
  },
];

function normalizeAlias(value) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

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
  const subjects = client.db('ufabc-matricula').collection('subjects');

  let planned = 0;
  let alreadySet = 0;
  let missing = 0;

  for (const entry of CURATED_ALIASES) {
    const alias = normalizeAlias(entry.alias).toUpperCase();

    for (const subjectName of entry.subjectNames) {
      const subject = await subjects.findOne({ name: subjectName });

      if (!subject) {
        missing += 1;
        console.warn(`[missing] ${alias} -> "${subjectName}"`);
        continue;
      }

      if ((subject.alias ?? []).includes(alias)) {
        alreadySet += 1;
        console.log(`[ok] ${alias} -> ${subject.name}`);
        continue;
      }

      planned += 1;
      console.log(`[${shouldApply ? 'apply' : 'plan'}] ${alias} -> ${subject.name}`);

      if (shouldApply) {
        await subjects.updateOne(
          { _id: subject._id },
          { $addToSet: { alias } }
        );
      }
    }
  }

  console.log(
    `planned=${planned} already=${alreadySet} missing=${missing} apply=${shouldApply}`
  );
} finally {
  await client.close();
}
