# Personal tracker workflow

The primary navigation is Today, Tasks, Projects and Time tracking. Today is the authenticated entry screen: capture a task, optionally choose a project, press Play, then stop and save. Projects open their filtered task list directly. The Tasks screen shows a compact list with completion and timer controls. Personal/work is one optional filter, rather than a separate navigation hierarchy.

The authenticated routes live under `/dashboard`: Today is `/dashboard/today`, followed by `/dashboard/tasks`, `/dashboard/projects`, and `/dashboard/time-tracking`. The dashboard root redirects to Today; legacy `/app` URLs redirect to the matching page and preserve query parameters. No data migration is needed for this URL change.

Advanced tools and existing URLs remain under More tools. Task types, priorities, phases, dates, development references and history remain available through expandable sections. These changes preserve existing data and authentication boundaries.

## Loading and updates

- Today, Tasks and Time tracking have no reporting or chart dependencies. Tasks has a separate lightweight list component; Time tracking reads session history directly. Charts remain in the advanced reports.
- The timer clock rerenders its own controls rather than the entire application shell.
- Dialogs and search are loaded on demand; development panels mount only when expanded.
- Bootstrap seeds the timer query, avoiding an immediate duplicate fetch while fresh.
- Mutations resolve when the write succeeds. Background query refreshes do not hold controls disabled. Today updates its task cache directly from successful writes.
- Task completion uses one shared control in Today, Tasks and report task lists. The pending intent immediately checks/strikes the task, disables duplicate clicks and announces Saving. A successful response updates cached task rows before refreshing filters; failure drops the intent, restores the confirmed status and reconciles with the server. Other tasks remain usable while a save is pending. Reduced-motion preferences disable the check animation.
- Activity and delivery filters use labeled, equally sized controls and shared card gutters. Skeletons use the same padded content area. Analytics tables align numeric headers/values and scroll within their own focusable region on narrow screens.
- Scope changes clear the previous task placeholder and show an update indicator; previous workspace results are not displayed as the new workspace.
- Authenticated API responses include Server-Timing for measuring request duration in browser developer tools. Production latency still depends on deployment and database location.

## Timer semantics

Stop immediately freezes the client display and shares a pending intent across timer controls. The request identifies the session. The server captures receipt time before authentication/database work, accepts at most 30 seconds of client network-delay correction, clamps the cutoff to the latest interval boundary and saves that cutoff rather than the eventual processing time. Retrying a committed stop returns the original session without stopping a newer session.

Failed network/server responses keep the frozen state and expose Retry stop. Validation failures revalidate authoritative state. Pending intents currently live in the browser query cache: reloading before an unconfirmed stop completes reloads the server's persisted timer. Very late uncommitted retries use server receipt time when outside the correction window. This is not an offline mutation queue. The display uses time since response receipt, avoiding device/server clock offset.

## Data and deployment

No schema, table, column or enum has changed. No migration is required for this update. Existing migrations, exports, archive/restore behavior and records are retained. Deploy the application normally against the existing database; do not reset or reseed it. Future schema changes should add a reviewed migration under drizzle and use the existing db:migrate workflow, with a backup before deployment.

An AI assistant remains future scope. Keep it behind an authenticated, user-scoped read interface with summaries and source links; choose a model/provider later. It is not part of the daily workflow or this release.

## Verification for this update

Unit tests cover the four primary routes, retained advanced routes and stop cutoff validation. The integration timer suite includes delayed stop processing and a retry after a new timer starts. Run integration/E2E only with a disposable TEST_DATABASE_URL: their setup resets the test schema. The configured local test database was unavailable during this implementation, so these suites could not be executed. Authenticated visual verification also requires signing in to the local preview.
