import { z } from 'zod';

const configSchema = z.object({
  ALLOWED_ORIGINS: z
    .string()
    .default(
      'https://sig.ufabc.edu.br,https://matricula.ufabc.edu.br,https://moodle.ufabc.edu.br,https://ufabc-matricula-snapshot.vercel.app,http://localhost:3000,http://localhost:3003,http://localhost:5000'
    )
    .transform((origins) => origins.split(',')),
  AWS_ACCESS_KEY_ID: z.string().default('AWS_ACCESS_KEY_ID_LOCALSTACK'),
  AWS_BUCKET: z.string().default('ufabc-next'),
  AWS_REGION: z.string().default('us-east-1'),
  AWS_SECRET_ACCESS_KEY: z.string().default('AWS_SECRET_ACCESS_KEY_LOCALSTACK'),
  AXIOM_DATASET: z.string().optional(),
  AXIOM_TOKEN: z.string().optional(),
  BACKOFFICE_EMAILS: z
    .string()
    .default('next.dev@aluno.ufabc.edu.br')
    .transform((emails) => emails.split(',')),
  CMCC_URL: z.string(),
  CRONOS_URL: z.string().default('http://localhost:5173'),
  ASSISTANT_INTERNAL_TOKEN: z.string().min(1),
  DATABASE_URL: z.url().default('postgresql://next:next@localhost:5433/next'),
  DB_IDLE_IN_TRANSACTION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(60_000),
  DB_LOCK_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),
  EXTRACTOR_INTERNAL_TOKEN: z.string().min(1),
  EXTRACTOR_URL: z.string(),
  HOST: z.string().min(4).default('0.0.0.0'),
  INTERNAL_TOKEN: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  LOCALSTACK_ENDPOINT: z.string().default('http://localhost:4566'),
  LOG_LEVEL: z.string().optional(),
  MEMORY_SAMPLE_INTERVAL_SECONDS: z.coerce.number().default(60),
  MEMORY_SNAPSHOT_COOLDOWN_MINUTES: z.coerce.number().default(15),
  MEMORY_SNAPSHOT_THRESHOLD_MB: z.coerce.number().default(1200),
  MONGODB_CONNECTION_URL: z
    .string()
    .default('mongodb://127.0.0.1:27017/ufabc-matricula'),
  NEXT_AGENT_URL: z.string(),
  NEXT_JOBS_ENABLED: z.stringbool().default(true),
  NODE_ENV: z.enum(['dev', 'test', 'prod']).default('dev'),
  NOTION_DATABASE_ID: z.string().default('notion_database_id'),
  NOTION_INTEGRATION_SECRET: z.string().default('notion_integration_secret'),
  OAUTH_GOOGLE_CLIENT_ID: z.string(),
  OAUTH_GOOGLE_SECRET: z.string().min(16),
  PORT: z.coerce.number().default(5000),
  PROTOCOL: z.enum(['http', 'https']).default('http'),
  RATE_LIMIT_MAX: z.coerce.number().default(100),
  REDIS_CONNECTION_URL: z.string().default('redis://localhost:6379'),
  SERVICE_HEADER: z.string().default('service-header'),
  STUDENT_JWT_SECRET: z.string().min(1),
  UFABC_PARSER_API_KEY: z.string().min(1),
  UFABC_PARSER_REQUESTER_KEY: z.string(),
  UFABC_PARSER_URL: z.string().default('https://ufabc-parser.com'),
  UFABC_PARSER_WEBHOOK_SECRET: z.string().min(1),
  USE_LOCALSTACK: z.stringbool().default(true),
  WEBHOOK_API_KEY: z.string().default('webhook-api-key'),
  WEB_URL: z.string().default('http://localhost:3000'),
  WHATSAPP_AUTH_SECRET: z.string().optional(),
});

export type Config = z.infer<typeof configSchema>;

export const Config = configSchema.parse(process.env);
