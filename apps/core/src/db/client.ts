import { better } from 'better-drizzle';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { Config } from '@/config.js';

import { relations } from './schemas/next-relations.js';

// postgres.js only connects on the first query.
const queryClient = postgres(Config.DATABASE_URL, {
  max: 10,
  connection: {
    statement_timeout: Config.DB_STATEMENT_TIMEOUT_MS,
    lock_timeout: Config.DB_LOCK_TIMEOUT_MS,
    idle_in_transaction_session_timeout:
      Config.DB_IDLE_IN_TRANSACTION_TIMEOUT_MS,
  },
});

export const db = better(drizzle({ client: queryClient, relations }));

export type Database = typeof db;

export async function closeDatabase() {
  await queryClient.end({ timeout: 5 });
}
