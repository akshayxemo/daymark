import { sql } from 'drizzle-orm';
import type { DbExecutor } from '@/server/db/client';
import { getUserSettings } from '../users/service';
import { todayIn } from '@/lib/dates';
import { listTasksQuerySchema } from '@/lib/validation/tasks';
import { listTasks } from '../tasks/service';
import { getDailyReview } from '../journal/service';

export type TrackerFilter = {
  workspaceId?: string;
  projectId?: string;
  from?: string;
  to?: string;
  search?: string;
  offset?: number;
};

function timeRows(userId: string, timezone: string) {
  return sql`select task_id, workspace_id, duration_seconds as seconds, (ended_at at time zone ${timezone})::date as day
    from work_sessions where user_id=${userId} and status='completed'
    union all select task_id, workspace_id, duration_seconds as seconds, work_date as day
    from time_entries where user_id=${userId} and deleted_at is null`;
}

export async function todayFeed(db: DbExecutor, userId: string, filter: TrackerFilter) {
  const settings = await getUserSettings(db, userId);
  const today = todayIn(settings.timezone);
  const scope = filter.workspaceId ? sql`and t.workspace_id=${filter.workspaceId}::uuid` : sql``;
  const [tasks, counts, review, recorded] = await Promise.all([
    listTasks(
      db,
      userId,
      listTasksQuerySchema.parse({
        bucket: 'today',
        day: today,
        workspaceId: filter.workspaceId,
        limit: 50,
        sort: 'planned',
        order: 'asc',
      }),
    ),
    db.execute<{ earlier: number; later: number; finished: number }>(sql`select
      count(*) filter(where not s.counts_as_completed and t.planned_date < ${today}::date)::int as earlier,
      count(*) filter(where not s.counts_as_completed and (t.planned_date is null or t.planned_date > ${today}::date))::int as later,
      count(*) filter(where s.counts_as_completed and (t.completed_at at time zone ${settings.timezone})::date=${today}::date)::int as finished
      from tasks t join task_statuses s on s.id=t.status_id where t.user_id=${userId} and t.archived_at is null ${scope}`),
    getDailyReview(db, userId, today, null),
    db.execute<{ seconds: number }>(sql`with recorded as (${timeRows(userId, settings.timezone)})
      select coalesce(sum(seconds),0)::int as seconds from recorded t where day=${today}::date ${scope}`),
  ]);
  return {
    today,
    workspaceId: filter.workspaceId ?? null,
    tasks,
    counts: counts[0]!,
    review,
    seconds: Number(recorded[0]?.seconds ?? 0),
  };
}
export type TodayFeed = Awaited<ReturnType<typeof todayFeed>>;

export type HistoryRecord = {
  id: string;
  taskId: string | null;
  title: string;
  body: string;
  day: string;
  kind: string;
  seconds: number;
  workspaceId: string | null;
  projectId: string | null;
};
export async function historyFeed(db: DbExecutor, userId: string, filter: TrackerFilter) {
  const { timezone } = await getUserSettings(db, userId);
  const rows = await db.execute<HistoryRecord>(sql`with records as (
    select t.id::text as id,t.id as "taskId",t.title,t.description as body,
      (coalesce(t.completed_at,t.created_at) at time zone ${timezone})::date::text as day,
      case when s.counts_as_completed then 'Finished' else 'Added' end as kind,
      0::int as seconds,t.workspace_id as "workspaceId",t.project_id as "projectId"
    from tasks t join task_statuses s on s.id=t.status_id where t.user_id=${userId}
    union all select ws.id::text,t.id,t.title,ws.description,(ws.ended_at at time zone ${timezone})::date::text,'Timer',ws.duration_seconds,t.workspace_id,t.project_id
    from work_sessions ws join tasks t on t.id=ws.task_id where ws.user_id=${userId} and ws.status='completed'
    union all select te.id::text,t.id,t.title,te.description,te.work_date::text,'Manual time',te.duration_seconds,t.workspace_id,t.project_id
    from time_entries te join tasks t on t.id=te.task_id where te.user_id=${userId} and te.deleted_at is null
    union all select id::text,null,title,content,entry_date::text,'Note',0,workspace_id,project_id from journal_entries where user_id=${userId} and archived_at is null
    union all select id::text,null,'Daily note',concat_ws(E'\n\n',nullif(notes,''),case when accomplishments<>'' then 'Accomplishments: '||accomplishments end,
      case when blockers<>'' then 'Blockers: '||blockers end,case when learnings<>'' then 'Learnings: '||learnings end,
      case when tomorrow_priorities<>'' then 'Tomorrow: '||tomorrow_priorities end,case when rating is not null then 'Rating: '||rating::text end),
      review_date::text,'Daily note',0,workspace_id,null from daily_reviews where user_id=${userId}
  ) select * from records where true
    ${filter.workspaceId ? sql`and "workspaceId"=${filter.workspaceId}::uuid` : sql``}
    ${filter.projectId ? sql`and "projectId"=${filter.projectId}::uuid` : sql``}
    ${filter.from ? sql`and day>=${filter.from}` : sql``} ${filter.to ? sql`and day<=${filter.to}` : sql``}
    ${filter.search ? sql`and (title ilike ${'%' + filter.search.replace(/[%_\\]/g, '\\$&') + '%'} or body ilike ${'%' + filter.search.replace(/[%_\\]/g, '\\$&') + '%'})` : sql``}
    order by day desc,id desc limit 51 offset ${filter.offset ?? 0}`);
  return { items: Array.from(rows).slice(0, 50), hasMore: rows.length > 50 };
}
export type HistoryFeed = Awaited<ReturnType<typeof historyFeed>>;

export async function insightsFeed(db: DbExecutor, userId: string, filter: TrackerFilter) {
  const { timezone } = await getUserSettings(db, userId);
  const scope = filter.workspaceId ? sql`and t.workspace_id=${filter.workspaceId}::uuid` : sql``;
  const project = filter.projectId ? sql`and t.project_id=${filter.projectId}::uuid` : sql``;
  const cohort = await db.execute<{
    finished: number;
    unrecorded: number;
    compared: number;
    estimatedMinutes: number;
    actualSeconds: number;
  }>(sql`
    with recorded as (${timeRows(userId, timezone)}), completed as (
      select t.id,case when r.id is not null then r.estimate_at_completion else t.estimated_minutes end as estimate,
        coalesce((select sum(seconds) from recorded where task_id=t.id),0) as actual
      from tasks t join task_statuses s on s.id=t.status_id
      left join lateral (select id,estimate_at_completion from task_completions where user_id=${userId} and task_id=t.id and completed_at=t.completed_at order by completed_at desc limit 1) r on true
      where t.user_id=${userId} and s.counts_as_completed ${scope} ${project}
        and (t.completed_at at time zone ${timezone})::date between ${filter.from}::date and ${filter.to}::date
    ) select count(*)::int as finished,count(*) filter(where actual=0)::int as unrecorded,
      count(*) filter(where actual>0 and estimate>0)::int as compared,
      coalesce(sum(estimate) filter(where actual>0 and estimate>0),0)::int as "estimatedMinutes",
      coalesce(sum(actual) filter(where actual>0 and estimate>0),0)::int as "actualSeconds" from completed`);
  const distribution = await db.execute<{
    workspace: string;
    project: string;
    day: string;
    seconds: number;
  }>(sql`
    with recorded as (${timeRows(userId, timezone)})
    select w.name as workspace,coalesce(p.name,'No project') as project,r.day::text as day,sum(r.seconds)::int as seconds
    from recorded r join tasks t on t.id=r.task_id join workspaces w on w.id=r.workspace_id left join projects p on p.id=t.project_id
    where r.day between ${filter.from}::date and ${filter.to}::date ${scope} ${project}
    group by w.name,p.name,r.day order by r.day`);
  return {
    ...cohort[0]!,
    distribution: Array.from(distribution),
    seconds: distribution.reduce((sum, r) => sum + Number(r.seconds), 0),
    from: filter.from!,
    to: filter.to!,
  };
}
export type InsightsFeed = Awaited<ReturnType<typeof insightsFeed>>;
