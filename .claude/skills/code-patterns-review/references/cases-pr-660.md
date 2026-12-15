# Regression case: PR #660

Human review of PR #660 (teacher chat PoC). Use it to check the skill: a review of that PR should produce at least these rule ids at these locations. Do not load this file during a normal review.

| # | Location | Human comment (summary) | Expected rule |
|---|---|---|---|
| 1 | `apps/core/src/connectors/llm-chat.ts:4` | Remove every code comment | CODE-1 |
| 2 | `apps/core/src/connectors/llm-chat.ts:41` | Reasoning-model regex should not be hardcoded | DOM-1 (CFG-1) |
| 3 | `apps/core/src/connectors/llm-chat.ts:83` | `/chat/completions` endpoint should come from env | CFG-1, DOM-1 |
| 4 | `apps/core/src/plugins/external/config.ts:40` | `CHAT_REASONING_EFFORT` belongs to TamanduAI | DOM-2 |
| 5 | `apps/core/src/plugins/external/config.ts:39` | Remove the model default and `CHAT_BASE_URL`; Next should not know them | CFG-2, DOM-2 |
| 6 | `apps/core/src/services/teacher-chat-prompt.ts:75` | Product name case: "UFABC next" | CODE-9 |
| 7 | `apps/core/src/services/teacher-chat-prompt.ts:140` | Prompts belong behind a TamanduAI route that takes context params | DOM-1 |
| 8 | `apps/core/src/services/teacher-chat-service.ts:78` | `maxTokens`/`temperature` are not Next's domain | DOM-1 |
| 9 | `apps/core/tests/integration/entities/teachers/chat-disabled.spec.ts:7` | Keep the import pattern with "decorators" | CODE-10 |
| 10 | `apps/core/tests/integration/entities/teachers/chat.spec.ts:15` | Use "decorators" | CODE-10 |
| 11 | `apps/core/tests/integration/entities/teachers/chat.spec.ts:213` | Migrate tests to the communications stack | TEST-5, TEST-6, TEST-7 |
| 12 | `apps/web/src/features/reviews/components/CommentsList/CommentsList.vue:85` | Use "decorators" | CODE-10 |
| 13 | `apps/web/src/features/reviews/components/TeacherChat/TeacherChatButton.vue:45` | Emit Mixpanel events for usage | WEB-1 |
| 14 | `apps/web/src/features/reviews/components/TeacherChat/TeacherChatPanel.vue:257` | Typing indicator or skeleton to hide latency | WEB-2 |
| 15 | `docs/proposals/teacher-chat/img/01-as-is-reviews.jpg` | No screenshots in `docs/`; ADR or card | DOC-1 |
| 16 | `scripts/chat-poc/eval.mjs:83` | No extra script to run the feature; use the pilot permission and existing flow | LOC-3, SIM-7 |
| 17 | `scripts/chat-poc/import-real.js:18` | Make it a database seed in the existing structure (PR #645) | LOC-1 |
| 18 | `scripts/chat-poc/nginx.conf:6` | Is this needed? | LOC-4 |
| 19 | `scripts/chat-poc/scenario.synthetic.json:99` | Move to the general seed | LOC-1 |
| 20 | `docker-compose.chat-poc.yml:13` | No new docker compose | LOC-2 |
| 21 | `package.json:15` | No separate scripts for one feature | LOC-3 |
| 22 | PR conversation | Gate with DB `permissions`, so the team tests it in prod first | ROL-8 |

## Findings the human review did not raise, that the skill should

| Location | Expected rule | Why |
|---|---|---|
| `scripts/chat-poc/export-real.js`, `import-real.js` | SEC-2 | Moves production records toward a public repo, even if the output is git-ignored. |
| `docs/proposals/teacher-chat/README.md` (costs table) | SEC-5, DOC-1 | Vendor costs and pricing belong in the card. |
| `apps/core/src/plugins/external/config.ts` (`CHAT_ENABLED`) and `VITE_CHAT_ENABLED` | ROL-8 | Env kill switch used as the only gate. |

A run passes when every row of the first table is matched by rule id and file (line ±5), and nothing in the second table is missed.
