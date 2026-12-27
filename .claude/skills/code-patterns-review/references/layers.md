# Layers — `apps/core`

```
apps/core/src/
├── app.ts                      # builds the app, registers plugins and v2 controllers
├── server.ts                   # listens only
├── config.ts                   # the only place env is read and validated (zod)
├── hooks/                      # jwt-verify, permission-verify, sessions: throw, never reply
├── errors/custom-errors.ts     # NextError subclasses, codes NEXxxxx
├── models/                     # Mongoose models
├── controllers/<entity>-controller.ts   # v2 endpoints
├── routes/                     # legacy filesystem routes: extend, do not add new ones
├── services/<entity>-service.ts
├── domain/<rule>-domain.ts      # rules shared by several entities, e.g. session-domain.ts
├── repositories/<entity>-repository.ts
├── mappers/<entity>-mapper.ts
├── schemas/v2/<entity>.ts
├── jobs/ + jobs/registry.ts
├── connectors/<external-api>.ts
└── utils/
```

Call direction: `controller | job -> service -> repository | connector`. A service calls the mapper and returns the response shape.

## Domain boundary with TamanduAI (DOM-1, DOM-2)

Next owns the academic domain: who the teacher is, which grades students got, what the teaching plan says, who may use a feature, how many questions a student has left. TamanduAI owns how a model is asked: prompts, model choice, provider, decoding parameters and prompt versions.

So a feature that answers with an LLM looks like this in Next:

```ts
// service: gather domain context, call the connector, map the answer
const context = { teacher, summary, subjectStats, plan, history };
const answer = await this.aiConnector.teacherChat({ context, userMessage });
return this.mapper.toResponse(answer);
```

and never like this:

```ts
const REASONING_MODEL = /^(?:gpt-5|o\d)/u;
const messages = [{ role: 'system', content: buildTeacherChatPrompt(context) }];
await this.llm.complete(messages, { maxTokens: 600, temperature: 0.2 });
```

Signals in a diff: files named `*-prompt.ts`; long strings such as "Você é um assistente…" or "## Regras obrigatórias"; `promptVersion`; `CHAT_MODEL`, `CHAT_BASE_URL`, `CHAT_REASONING_EFFORT`, `CHAT_API_KEY` in `config.ts`; a connector that posts to `/chat/completions`.

Known debt: `connectors/ai-proxy.ts#requestNaturalResponse` still builds a prompt inside Next. Do not use it as a model. When a PR touches it, suggest moving the prompt to TamanduAI.

Quota counters, rate limits and permission checks are Next's: they are about students, not about models.

## Configuration (CFG-1, CFG-2)

- Add the variable to the zod schema in `apps/core/src/config.ts` and read it from `Config` in the connector or service that needs it, or `app.config` in a plugin.
- An endpoint is configuration: `` `${baseUrl}/chat/completions` `` inside a connector is a CFG-1 finding even if `baseUrl` is configurable.
- If the value belongs to another service, DOM-2 wins: the variable should not exist in Next at all.

## Controllers (LAY-2, LAY-8, LAY-12)

Parse the request, call the service, return. Every route declares its zod schemas and a `preHandler`: `jwtVerifyHook`, or `permissionVerifyHook([...])` for a gated feature (see `rollout.md`). Cache lookups through `app.cache` are fine in the controller, as in `teacher-summary-controller.ts`.

## Services, repositories, mappers (LAY-5 … LAY-9)

- A service extends `BaseService`, takes `(context: AppContext)` and passes that context to every repository and connector it builds (CODE-7, `docs/adr/0002-app-context.md`).
- Query code lives in a repository. Existing services that call models directly are legacy; new queries go through the repository (LAY-6).
- Mappers are flat and are the only place a response object is built (LAY-7, LAY-9, DATA-4).

## Connectors (LAY-10, LAY-11)

One per external API, extending `BaseRequester`. Build the request, forward the trace id, return typed data, translate vendor errors into custom errors. No business decisions and no prompt text (DOM-1).

## Errors (CODE-2, CODE-4)

Throw `NextError` subclasses from `errors/custom-errors.ts`. A new code takes the lowest free `NEXxxxx` gap.
