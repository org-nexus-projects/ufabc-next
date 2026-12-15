# Rollout checklist

Check the PR description and diff for each item that applies. ROL-1 to ROL-7 are shared with `communications-api-v2`.

- **ROL-1** (shared) Schema change: a Mongo change that existing documents need (new required field, renamed field, new index) has a `mongosh` script under `scripts/docker/mongo/mongosh/`, and the command to run in prod is in the PR description.
- **ROL-2** (shared) Queue change: renamed or removed queues and job names say how pending jobs are drained before merge.
- **ROL-3** (shared) Backfill or new job: a single command or call exists to trigger it after merge, and the first run is small before full scale.
- **ROL-4** (shared) Monitoring: the PR names where to watch the rollout (Axiom dataset, BullMQ board, Mixpanel events from WEB-1), and what a healthy run looks like.
- **ROL-5** (shared) Job timing: batch size times per-item delay fits inside the schedule interval.
- **ROL-6** (shared) Reversibility: say how to undo it, or say it cannot be undone.
- **ROL-7** (shared) PR body: follows `.github/PULL_REQUEST_TEMPLATE.md`, concise, bullets, diagrams or code snippets. No essay and no "I ran tests".
- **ROL-8** A new or experimental feature is gated by the user's `permissions` (`User.permissions` in MongoDB), so the team tests it in production first. The API route uses `permissionVerifyHook(['admin', '<feature>'])` and the portal hides the entry point for users without it (`frontend.md`). An env kill switch (`*_ENABLED`, `VITE_*_ENABLED`) is not a substitute for the permission gate. The PR body says which permission to grant and how.
