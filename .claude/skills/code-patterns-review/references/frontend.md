# Portal — `apps/web` and `packages/services`

## Imports (CODE-10)

```ts
// finding: line added next to legacy relative imports
import { TeacherChatButton } from '../TeacherChat';

// fix
import { TeacherChatButton } from '@/features/reviews/components/TeacherChat';
```

Flag only the lines the PR adds. `../SingleComment` and `../TeacherSummary` in the same file are legacy.

## Feature gate (ROL-8)

Show the entry point only to users holding the feature's permission, not behind `import.meta.env.VITE_*_ENABLED`:

```ts
const authStore = useAuthStore();
const canUseTeacherChat = computed(() =>
  (authStore.user?.permissions ?? []).some((permission) =>
    ['admin', 'teacher-chat'].includes(permission)
  )
);
```

For a menu entry, set `permissions` on the item in `components/layout/AppBar/navigation.ts`; `useNavigationItems.ts` already filters by it.

## Metrics (WEB-1)

```ts
// helpers/WebEvent.ts
TEACHER_CHAT_OPENED = 'teacher_chat_opened',
TEACHER_CHAT_MESSAGE_SENT = 'teacher_chat_message_sent',
TEACHER_CHAT_FAILED = 'teacher_chat_failed',

// component
eventTracker.track(WebEvent.TEACHER_CHAT_OPENED, { teacherId });
```

Event names are snake_case and prefixed by the feature. Never send the student's question or any free text.

## Latency (WEB-2)

When `isPending` only disables the send button and nothing appears in the message list, flag it. Show a typing indicator or `v-skeleton-loader` where the answer will appear.

## API boundary (WEB-3, DATA-9)

Calls go through an endpoint module in `packages/services/src/` with its shared type in `packages/services/src/types/`. A contract change updates the module, the type and every portal consumer in the same PR (`packages/services/AGENTS.md`).

## Tests in the portal

Portal tests use Vitest, Testing Library and the MSW handlers in `apps/web/src/mocks/`. The TEST rules in `testing.md` are about `apps/core` integration tests; for the portal, check only that a new component with behavior has a `*.test.ts` next to it, and that it mocks the API through MSW, not by stubbing `@next/services`.
