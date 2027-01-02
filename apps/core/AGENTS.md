# Core API

Scope: `apps/core`, the Fastify API and its data-processing flows.

## Endpoint path

Before changing an endpoint, locate the handler that owns it. This API registers both explicit v2 controllers and filesystem routes; extend the existing path instead of creating a duplicate endpoint.

## Contract changes

When an API contract changes, account for its schema, handler, persistence path, `@next/services` client surface, and affected consumers.

Remote systems, database exports, and student records are sensitive-data boundaries. Follow the root instructions before operating on them.

## Request and job context

New code follows `docs/adr/0002-app-context.md`:

- Construct services, repositories and connectors with `(context: AppContext)`; other options go in a second argument.
- Repositories take only `context` and call their Mongoose model directly. Services instantiate them; services do not query models.
- Entities already in Postgres follow `docs/adr/0003-postgres.md`: repositories use `this.db`, and a service method with several writes uses `@Transactional()`. Change `database.sql` and `src/db/schemas` together.
- Controllers pass `request.context`. A job handler receives `{ job, logger, globalTraceId }` and starts with `const context = new AppContext(globalTraceId)`.
- Dispatch jobs with `new QueueConnector(context)`, which stamps `globalTraceId`. Only tests call `jobManager.get()` directly.
- Never forward `globalTraceId` in job data by hand.
- Connectors and services read configuration from `Config` (`@/config.js`). They do not receive it from the caller.
- HTTP connectors extend `BaseRequester` and call `super({ context, baseURL })`. Files go through `StorageConnector`, which owns the bucket and the S3 client.
