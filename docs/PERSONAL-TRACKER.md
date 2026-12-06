# Personal tracker workflow

Daymark now centers on three routes:

- `/dashboard/today`: title-only capture, area filters, optional details, Later, unfinished work, completed work, and one daily note.
- `/dashboard/history`: searchable tasks, timer sessions, manual entries, journal notes, and preserved structured reviews, grouped by local work date.
- `/dashboard/insights`: recorded time, finished tasks, missing time, distributions, and estimate comparisons for the same completed-task cohort.

Existing URLs redirect to these views and retain query parameters. Task and project identifiers and date filters remain usable in links. Projects are managed inside the project selector; archiving preserves their tasks and history. Advanced task references, deliveries, and change history remain in task details. Account settings, authentication, and exports remain available.

## Completion and time

`POST /api/v1/tasks/:taskId/complete` requires an authenticated session and a UUID `requestId`. `timeChoice` is `existing`, `manual`, or `unrecorded`. Manual requests also provide integer `minutes` (1–1440) and `workDate` (`YYYY-MM-DD`). Running-timer completion accepts `requestedAt` as the click timestamp, using the existing bounded clock correction and server receipt time.

The service locks the caller's timer/settings row before the task, verifies ownership and current state, then saves manual time, audit history, completion, and a receipt in one transaction. Repeating the same request returns the current task without adding time or re-completing a reopened task. A reused identifier with a different payload conflicts. If time appeared while a manual/unrecorded completion form was open, the response is HTTP 409 and the user must review the current task.

Receipts preserve the estimate at completion. Older records retain their existing time; no historical durations are inferred from estimates. Missing actual time is excluded from comparisons. Actual time can be added or corrected from task details. Reopening preserves time entries.

The browser displays the confirmed intent immediately, stores an uncertain save for safe retry in account-scoped session storage, and updates task caches before background reporting refreshes. Timer display freezes during stop/completion. Initial bootstrap excludes tags, phases, task types, and global task counts; contextual configuration, History, Insights, Later, and task details load on demand.

## Migration and validation

`0002_ordinary_blob.sql` adds only `task_completions`, its ownership foreign key, retry index, and Data API protections. Apply it with `pnpm db:migrate`; existing tables and records are retained. Receipts are included in portable exports/restores. No new environment variables are required.

Validation: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `pnpm test:integration` against a disposable PostgreSQL database. The integration suite resets its target: always supply a dedicated `TEST_DATABASE_URL`, never the application database. Tests cover estimates above/below actual time, unknown time and correction, timer cutoffs and pauses, retry deduplication, reopened tasks, simultaneous devices, ownership isolation, preserved reviews, and exports.

Browser checks cover title-only capture, completion confirmation, cancellation, unknown time, preserved historical details, and layouts at 360px, 390px, and desktop widths. Real-device virtual keyboards and screen readers should receive an additional device pass before public release. AI, team features, new integrations, and offline synchronization remain deferred.
