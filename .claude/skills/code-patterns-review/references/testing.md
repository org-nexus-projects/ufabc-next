# Testing — `apps/core`

The target is the test stack of `communications-api-v2`: integration tests drive the running app from outside, through its endpoints, as plain sequential code. The TEST rules are shared with that repo.

## Target layout

```
apps/core/tests/
├── emulators/       one per external HTTP API with state (tamanduai, ufabc-parser, moodle)
├── generators/      random ids, teachers, components, summaries, emulator bodies
├── tools/           ClientRequest (inject + JWT), Helpers, waitFor*
├── integration/     <entity>/<feature>.test.ts
├── setup.ts         starts containers, emulators and the app once per test process
└── unit/            pure logic only
```

Code from `src` is imported through `@/` (CODE-10). Helpers inside `tests/` may use relative imports until a tests alias exists (`communications-api-v2` uses `#tests`).

## Shape of a test

```ts
import { api, tamanduaiEmulator } from '../../setup.ts';
import { Generator } from '../../tools/generators.ts';

const generate = new Generator();

it('answers a question about a teacher with the teaching plan as context', async () => {
  tamanduaiEmulator.reset();
  const teacher = await generate.teacherWithPlan();
  const student = await api.loginAs(generate.user({ permissions: ['teacher-chat'] }));
  tamanduaiEmulator.answerWith('A P1 é em 10/03.');

  const response = await student.post(`/teachers/${teacher.id}/chat`, { message: 'Quando é a P1?' });

  expect(response.status).toBe(200);
  expect(response.body.answer).toBe('A P1 é em 10/03.');
  expect(tamanduaiEmulator.lastContext().plan.schedule).toHaveLength(teacher.plan.schedule.length);
});
```

- Blank lines separate arrange, act, assert. No comments labelling steps (CODE-1).
- The emulator keeps state; assert on what it received, not on call counts (TEST-6).

## How ufabc-next differs today

The current suites (`tests/integration/**`) use `startTestStack()` in `beforeAll`, `stack.stop()` in `afterAll`, relative imports, inline `Model.create(...)` literals, a test-only route (`POST /_test/token` from `plugins/v2/test-utils.ts`) and `vi.fn` spies on `fetch`. That is legacy. Do not flag it in files the PR does not touch.

For **new or rewritten test files**:

| Pattern in the new file | Rule | Severity until `tests/setup.ts` exists | After |
|---|---|---|---|
| `beforeAll` / `afterAll` / `beforeEach` | TEST-5 | should-fix | blocker |
| `import … from '../../../../src/…'` | CODE-10 | blocker | blocker |
| Inline `XModel.create({...})` for data an endpoint can create | TEST-3 | should-fix | blocker |
| Inline literals for teachers, summaries, components | TEST-7 | should-fix | blocker |
| `vi.spyOn(globalThis, 'fetch')` or call-count asserts on an HTTP dependency | TEST-6 | should-fix | blocker |
| `setTimeout` / `sleep` to wait for a job | TEST-9 | blocker | blocker |
| New write endpoint or job without an integration test | TEST-11 | blocker | blocker |
| Logic copied from the implementation (prompt text, mapping) | TEST-12 | blocker | blocker |
| New test-only route, env branch or port in `src` | TEST-8 | blocker | blocker |

The severity steps up once the shared base (`tests/setup.ts`, `tools/`, `generators/`, first emulator) is merged in `apps/core`.

## Data that no endpoint creates

Teachers, components, enrollments and summaries enter Next through sync jobs, not through public endpoints. Tests may write them to MongoDB, but only through a generator (`generate.teacherWithPlan()`), with random ids, never truncating collections (TEST-3).

## Reviewer checklist

- A new write endpoint or job has an integration test (TEST-11).
- No `sleep`, fixed delay or collection truncation.
- No secret in a test; tokens come from generated users and local env values.
- Assertions check the response and a re-read, not only call counts.
- No logic copied from the implementation into the test.
