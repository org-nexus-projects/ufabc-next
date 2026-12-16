# Local stack and docs

The local stack is `docker-compose.yml` (`next-db`, `next-redis`, `localstack`, `core`) started through `pnpm dev` (ADR 0001). A feature fits into it; it does not bring its own.

## Seeds (LOC-1, SEC-2)

Mongo runs every file in `scripts/docker/mongo/initdb.d/` on the first start with an empty volume. A feature that needs local data adds a file there, in the shape of `zz-example-comment.js`:

```js
{
  const database = db.getSiblingDB('ufabc-matricula');
  const teacherId = ObjectId('091fea1312d929985ce9388b');
  const now = new Date();

  database.teachers.updateOne(
    { _id: teacherId },
    { $setOnInsert: { name: 'docente de exemplo', alias: [], createdAt: now, updatedAt: now } },
    { upsert: true }
  );
}
```

- Fixed `ObjectId`s, so the seed is idempotent and other seeds can reference it.
- `$setOnInsert` + `upsert: true`; never `deleteMany` or `drop` in a seed.
- Fictitious names and text only. Scenario data for an eval (`scenario.*.json`) also belongs in the seed, not in a feature folder.
- `export-real.js`, `import-real.js`, `sync-from-remote.sh`-style flows that move production data are SEC-2 blockers when added to the repo.

## Compose, scripts, infra (LOC-2, LOC-3, LOC-4)

| Signal in the diff | Rule |
|---|---|
| `docker-compose.<feature>.yml`, a second compose project (`-p next-<feature>`) | LOC-2 |
| `"<feature>:up"`, `"<feature>:seed"`, `"<feature>:eval"` in the root `package.json` | LOC-3 |
| `scripts/<feature>/eval.mjs`, `seed.js`, `reports/` | LOC-3, SIM-7 |
| `nginx.conf`, a proxy or Dockerfile that exists only to prove the feature works | LOC-4 |

The fix is the same for all of them: run the feature with `pnpm dev`, the user permission that gates it (ROL-8) and the seed (LOC-1). An evaluation that must run outside CI belongs to the issue or to TamanduAI's own tooling.

## Docs (DOC-1)

`docs/` holds `adr/NNNN-<title>.md` and `agents/*.md`, and nothing else. A proposal with screens, diagrams and costs becomes:

- an ADR with the decision, its context and its consequences, in text; and
- the issue or card, with screenshots, costs and the go/no-go criteria.

`docs/proposals/<feature>/img/*.jpg`, `*.html` and `*.svg` are DOC-1 findings. Costs and vendor pricing are also SEC-5.
