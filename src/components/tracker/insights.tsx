'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { addDays } from '@/lib/dates';
import { useApp } from '../app/context';
import type { InsightsFeed } from '@/server/modules/tracker/service';
import { ErrorText, Loading, duration } from './shared';
import s from './tracker.module.css';

export function Insights() {
  const app = useApp();
  const params = useSearchParams();
  const projectId = params.get('project') ?? params.get('projectId') ?? undefined;
  const [from, setFrom] = useState(
    params.get('from') ?? params.get('date') ?? addDays(app.today, -6),
  );
  const [to, setTo] = useState(params.get('to') ?? params.get('date') ?? app.today);
  const query = useQuery({
    queryKey: ['tracker', 'insights', app.workspaceId, from, to, projectId],
    queryFn: () =>
      api.get<InsightsFeed>('/tracker/insights', {
        workspaceId: app.workspaceId,
        from,
        to,
        projectId,
      }),
    enabled: !!from && !!to && from <= to,
    staleTime: 60_000,
  });
  const data = query.data;
  const difference = data ? Math.round(data.actualSeconds / 60) - data.estimatedMinutes : 0;
  const aggregate = (key: 'workspace' | 'project' | 'day') => {
    const values = new Map<string, number>();
    data?.distribution.forEach((r) => values.set(r[key], (values.get(r[key]) ?? 0) + r.seconds));
    return [...values].sort((a, b) => (key === 'day' ? a[0].localeCompare(b[0]) : b[1] - a[1]));
  };
  return (
    <div className={s.page}>
      <div>
        <h1 className={s.sectionTitle} style={{ fontSize: 30 }}>
          Insights
        </h1>
        <p className={s.subtle}>A little perspective on where your time goes.</p>
      </div>
      <div className={s.filters}>
        {[7, 30].map((n) => (
          <button
            key={n}
            className={s.chip}
            aria-pressed={from === addDays(app.today, 1 - n) && to === app.today}
            onClick={() => {
              setFrom(addDays(app.today, 1 - n));
              setTo(app.today);
            }}
          >
            Last {n} days
          </button>
        ))}
      </div>
      <div className={s.grid}>
        <label className={s.field}>
          From
          <input
            type="date"
            required
            max={to}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className={s.field}>
          To
          <input
            type="date"
            required
            min={from}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
      </div>
      <label className={s.field}>
        Area
        <select
          value={app.workspaceFilter}
          onChange={(e) => app.setWorkspaceFilter(e.target.value)}
        >
          <option value="all">All areas</option>
          {app.workspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </label>
      {query.isLoading && <Loading />}
      <ErrorText error={query.error} />
      {from > to && <p className={s.error}>The start date must come before the end date.</p>}
      {data && (
        <>
          <div className={s.metrics}>
            <div className={s.metric}>
              <strong>{duration(data.seconds)}</strong>
              <span>Time recorded</span>
            </div>
            <div className={s.metric}>
              <strong>{data.finished}</strong>
              <span>Tasks finished</span>
            </div>
          </div>
          <section className={s.stack}>
            <h2 className={s.sectionTitle}>Estimate and actual</h2>
            {data.compared > 0 ? (
              <>
                <p>
                  {duration(data.estimatedMinutes * 60)} estimated · {duration(data.actualSeconds)}{' '}
                  recorded
                </p>
                <p className={s.subtle}>
                  {Math.abs(difference)} minutes{' '}
                  {difference > 0 ? 'above' : difference < 0 ? 'below' : 'from'} estimate, across
                  the same {data.compared} finished task{data.compared === 1 ? '' : 's'}.
                </p>
              </>
            ) : (
              <p className={s.subtle}>
                Finish a task with both an estimate and recorded time to compare them here.
              </p>
            )}
            <p className={s.subtle}>
              {data.unrecorded} finished task{data.unrecorded === 1 ? ' has' : 's have'} no recorded
              time. These are excluded from comparisons.
            </p>
          </section>
          <Distribution title="Time by day" rows={aggregate('day')} />
          <Distribution title="Areas" rows={aggregate('workspace')} />
          <Distribution title="Projects" rows={aggregate('project')} />
          <p className={s.subtle}>
            Time totals use work dates. Comparisons use all recorded time for tasks finished in this
            period. Missing time is never treated as zero effort.
          </p>
        </>
      )}
    </div>
  );
}
function Distribution({ title, rows }: { title: string; rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <section>
      <h2 className={s.sectionTitle}>{title}</h2>
      {rows.length ? (
        rows.map(([name, seconds]) => (
          <div className={s.barRow} key={name}>
            <span>{name}</span>
            <span>{duration(seconds)}</span>
            <div className={s.bar}>
              <i style={{ width: `${(seconds / max) * 100}%` }} />
            </div>
          </div>
        ))
      ) : (
        <p className={s.subtle}>No time recorded in this period.</p>
      )}
    </section>
  );
}
