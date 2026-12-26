# Rules

Cite these ids in findings. Ids marked **(shared)** mean the same thing in `communications-api-v2`; keep them in sync when either repo changes one. Rules that do not apply to this repo (MongoDB, no SQL transactions) are listed at the end so the numbering stays aligned.

## SEC: secrets and PII (always blockers)

- **SEC-1** (shared) No secret in source, committed `.env`, fixtures or seed files. Removing a file does not remove it from history: report that the value must be rotated.
- **SEC-2** (shared) No real personal data (RA, e-mail, name, comments, enrollments, student records) in seeds, fixtures, tests, docs or scripts. Generate it. A script that exports production data into the repo, even "read-only" or git-ignored, is a blocker.
- **SEC-3** (shared) Never log passwords, tokens, API keys or PII. Never log a student's free text (a chat question, a comment body); log metadata only.
- **SEC-4** (shared) Error `additionalData` and error messages never leak stack traces, DB errors, provider responses or secrets.
- **SEC-5** The repo is public. Nothing in the PR (code, docs, images, PR body) carries private URLs, internal dashboards, costs or vendor contracts that `docs/agents/public-repository.md` keeps local.

## DOM: domain boundary

- **DOM-1** LLM logic lives in TamanduAI, not in Next: system prompts, prompt versions, model name, provider base URL, `temperature`, `max_tokens`, `reasoning_effort`, model-family detection. Next gathers domain context (teacher, summary, grade distribution, teaching plan, history) and sends it to a TamanduAI route through `AIProxyConnector` (`NEXT_AGENT_URL`). A new connector that talks to OpenAI, Ollama or `/chat/completions` directly is a blocker.
- **DOM-2** Next config holds only what Next itself needs to know. Settings that belong to another service (model, provider, effort, prompt tuning) are not env vars of Next; they are parameters of that service.

## CFG: configuration

- **CFG-1** URLs, endpoints, paths of external APIs and values that change per environment come from `apps/core/src/plugins/external/config.ts` (read through `app.config`), not from literals or string concatenation in a connector or service. Nothing outside `config.ts` reads `process.env` in new code.
- **CFG-2** No `.default(...)` for a variable that points at a service or decision Next does not own. Required values fail at boot; optional ones use `.optional()` and the caller handles absence. Local defaults that follow the file's existing pattern (`localhost`, LocalStack) are fine.

## SIM: simplicity

- **SIM-1** (shared) Prefer the flatter shape. No layer, class or abstraction without a need that exists today.
- **SIM-2** (shared) No inheritance between services or domains beyond the existing `BaseService`/`BaseRepository`, and no `protected` fields opened up to make a subclass work.
- **SIM-3** (shared) No passthrough methods that only forward to another class.
- **SIM-4** (shared) No dead code: unused methods, constants, exports, or private helpers with no caller.
- **SIM-5** (shared) No duplicated routes, schemas or blocks. Define shared pieces once. Extend the endpoint that owns a path instead of adding a second one (`apps/core/AGENTS.md`).
- **SIM-6** (shared) A helper or constant used once is inlined at its caller.
- **SIM-7** (shared) No ad-hoc tables, scripts, runners or report folders to investigate or demo one case. Use logs, a query or the existing dev flow.
- **SIM-8** (shared) A query too complex to review is allowed only if it is temporary.

## LAY: layers in `apps/core` (see `layers.md`)

- **LAY-2** (shared) A controller calls only its service. No repository, model or connector in a controller.
- **LAY-4** (shared) A job calls the same service a controller would. No rules, models or connectors in a job.
- **LAY-5** (shared) A rule that fits one entity stays in that entity's service.
- **LAY-6** (shared) New data access goes through the collection's repository when one exists. A PR that adds several queries to a collection with no repository creates one.
- **LAY-7** (shared) A mapper is flat: one model in, one response out. No logic, no I/O.
- **LAY-8** (shared) Every new route declares `params`, `querystring`, `body` and `response` zod schemas in `src/schemas/v2/`, and types are inferred from them.
- **LAY-9** (shared) The service calls the mapper and returns the response shape. Only mappers build API responses.
- **LAY-10** (shared) Utils are pure. Connectors hold no business decisions unless there is no alternative.
- **LAY-11** (shared) Third-party SDK clients are used only inside a connector. Vendor errors are translated inside the connector.
- **LAY-12** New endpoints are v2 controllers in `src/controllers/` registered in `app.ts`, not new filesystem routes under `src/routes/`.

## DATA: identifiers and storage

- **DATA-4** (shared) Never spread or return a raw Mongoose document into a response. A mapper builds it.
- **DATA-5** (shared) Never discard data: no hard deletes, no skip-and-forget. Save it, or fail loudly on ambiguity.
- **DATA-8** (shared) One concept has one name, as defined in `CONTEXT.md`. Do not use `User` and `Student`, or `Subject` and `Component`, as synonyms.
- **DATA-9** (shared) Do not change an external contract (method, path, body) inside an unrelated feature PR. A contract change updates schema, handler, `@next/services` and consumers together.

## CODE: naming and control flow

- **CODE-1** (shared) No code comments. Explanation goes in the PR body, an ADR or the issue. Tool directives (`// oxlint-disable-next-line <rule>`, `// @ts-expect-error <reason>`) are allowed.
- **CODE-2** (shared) Never `new Error()` in new code; throw a custom error from `src/errors/custom-errors.ts`. Never reply from a hook; throw.
- **CODE-3** (shared) An error class is thrown, not constructed only to format a log line.
- **CODE-4** (shared) New error codes (`NEXxxxx`) fill the lowest free gap. Grep every `NEX\d{4}` before assigning one.
- **CODE-6** (shared) Route descriptions match what the route does.
- **CODE-7** (shared) `globalTraceId` flows through the whole chain. Never create a fresh one mid-chain. New classes in `apps/core` take `(context: AppContext)` and new dispatches go through `QueueConnector(context)` (`docs/adr/0002-app-context.md`).
- **CODE-8** (shared) One change per PR: no drive-by reformatting and no unrelated fixes.
- **CODE-9** The product is written **UFABC next** in user-facing text, prompts and docs.
- **CODE-10** Code under an app's `src` is imported through the `@/` alias (the team calls these "decorators"), from `apps/core/src`, `apps/core/tests` and `apps/web/src` alike. No `../` into `src`, not even for a sibling folder, on lines the PR adds. Helpers inside `tests/` may import each other relatively.

## WEB: portal (see `frontend.md`)

- **WEB-1** A new user interaction (open, close, send, error, suggestion clicked) emits `eventTracker.track(WebEvent.X, params)` with the event declared in `apps/web/src/helpers/WebEvent.ts`. Params carry metadata, never the student's free text.
- **WEB-2** A request that can take more than about a second shows progress in the content area (typing indicator, `v-skeleton-loader`), not only a disabled button.
- **WEB-3** Portal API calls go through `@next/services`. No `fetch` or `axios` in the portal.

## LOC: local stack (see `local-dev.md`)

- **LOC-1** Local data is a seed in `scripts/docker/mongo/initdb.d/`, in the shape of `zz-example-comment.js`: fixed `ObjectId`s, `updateOne` with `$setOnInsert` and `upsert: true`, fictitious names and text.
- **LOC-2** No new `docker-compose.*.yml`. A service the whole team needs goes into `docker-compose.yml`; a service only one feature needs is a sign the feature belongs elsewhere.
- **LOC-3** No feature-specific scripts in the root `package.json` and no separate runner (`eval.mjs`, `seed.js`, `*:up`) to start or test one feature. Use `pnpm dev` with the feature's permission or env and the existing tests.
- **LOC-4** No new infra config (nginx, proxies, Dockerfiles) without a need the PR states.

## DOC: documentation

- **DOC-1** `docs/` is flat: `docs/adr/NNNN-*.md` and `docs/agents/*.md`. No proposal folders, screenshots, HTML or SVG under `docs/`. A proposal becomes an ADR; screenshots and costs stay in the issue or card.

## TEST: tests (see `testing.md`)

- **TEST-1** (shared) Black-box: drive the app only through its endpoints and assert the response. Never enqueue a job directly. Do not import `src`, except the app factory.
- **TEST-2** (shared) After every modifying call, re-read the entity through a GET and assert the updated state.
- **TEST-3** (shared) Create entities through endpoints. Write to the database only for entities that no production endpoint creates (teachers, components, summaries come from sync jobs), through a generator, never inline literals.
- **TEST-4** (shared) One flow per test, written as plain sequential code in the order of the logic. No step helper.
- **TEST-5** (shared) Each test sets up its own state and does not depend on another test or on order. No lifecycle hooks; resources start at module level in `tests/setup.ts`.
- **TEST-6** (shared) External HTTP services (TamanduAI, UFABC Parser, Moodle) are emulators with state. Assert on the state they hold, not on call counts, unless the count is the behavior.
- **TEST-7** (shared) Payloads and emulator bodies come from generators. A static JSON fixture is allowed only for a real captured contract.
- **TEST-8** (shared) No test hooks in new production code: no test-only route, port or env branch.
- **TEST-9** (shared) Wait by polling a GET with a timeout. Never `sleep` or a fixed delay.
- **TEST-10** (shared) Pacing delays are configurable and zero in tests. No secrets in tests.
- **TEST-11** (shared) A new write endpoint or job has an integration test.
- **TEST-12** (shared) Do not copy implementation logic into the test.

## ROL: rollout

See `rollout.md`.

## Not used in this repo

`TX-1`…`TX-5`, `LAY-1`, `LAY-3`, `DATA-1`, `DATA-2`, `DATA-3`, `DATA-6`, `DATA-7`, `CODE-5`: they describe the Postgres, table-service and domain layout of `communications-api-v2`. Revisit them if ufabc-next moves to that layout.
