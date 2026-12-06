'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { useProjects } from '@/lib/api/queries';
import { useApp } from '../app/context';
import type { HistoryFeed, HistoryRecord } from '@/server/modules/tracker/service';
import { Sheet, ErrorText, Loading, duration } from './shared';
import s from './tracker.module.css';

export function History() {
  const app = useApp();
  const params = useSearchParams();
  const projects = useProjects({ includeArchived: true });
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [term, setTerm] = useState(search);
  const [from, setFrom] = useState(params.get('from') ?? params.get('date') ?? '');
  const [to, setTo] = useState(params.get('to') ?? params.get('date') ?? '');
  const [project, setProject] = useState(params.get('project') ?? params.get('projectId') ?? '');
  const [offset, setOffset] = useState(0);
  const [record, setRecord] = useState<HistoryRecord | null>(null);
  const query = useQuery({
    queryKey: ['tracker', 'history', app.workspaceId, term, from, to, project, offset],
    queryFn: () =>
      api.get<HistoryFeed>('/tracker/history', {
        workspaceId: app.workspaceId,
        search: term,
        from,
        to,
        projectId: project,
        offset,
      }),
    staleTime: 30_000,
  });
  const groups = Map.groupBy(query.data?.items ?? [], (r) => r.day);
  return (
    <div className={s.page}>
      <div>
        <h1 className={s.sectionTitle} style={{ fontSize: 30 }}>
          History
        </h1>
        <p className={s.subtle}>Your work, time, and notes. All in one place.</p>
      </div>
      <form
        className={s.capture}
        onSubmit={(e) => {
          e.preventDefault();
          setTerm(search);
          setOffset(0);
        }}
      >
        <input
          aria-label="Search past work"
          placeholder="Find a task or note…"
          maxLength={120}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button className={s.button}>Search</button>
      </form>
      <details
        className={s.disclosure}
        open={!!params.get('project') || !!params.get('date') || undefined}
      >
        <summary>Filter history</summary>
        <div className={s.grid}>
          <label className={s.field}>
            Area
            <select
              value={app.workspaceFilter}
              onChange={(e) => {
                app.setWorkspaceFilter(e.target.value);
                setOffset(0);
              }}
            >
              <option value="all">All areas</option>
              {app.workspaces.map((w) => (
                <option value={w.id} key={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            Project
            <select
              value={project}
              onChange={(e) => {
                setProject(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">All projects</option>
              {projects.data?.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            From
            <input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setOffset(0);
              }}
            />
          </label>
          <label className={s.field}>
            To
            <input
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setOffset(0);
              }}
            />
          </label>
        </div>
      </details>
      {query.isLoading && <Loading />}
      <ErrorText error={query.error} />
      {query.data?.items.length === 0 && <p className={s.empty}>No work matches these filters.</p>}
      {[...groups].map(([day, items]) => (
        <section key={day}>
          <h2 className={s.sectionTitle}>
            {new Date(day + 'T12:00:00').toLocaleDateString(undefined, {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </h2>
          {items.map((r) => (
            <button
              key={`${r.kind}-${r.id}`}
              className={s.record}
              onClick={() => (r.taskId ? app.openTask(r.taskId) : setRecord(r))}
            >
              <strong>{r.title}</strong>
              <p>
                {r.kind}
                {r.seconds > 0 ? ` · ${duration(r.seconds)}` : ''}
                {r.workspaceId ? ` · ${app.workspaceLabel(r.workspaceId)}` : ''}
              </p>
              {!r.taskId && r.body && (
                <p>{r.body.length > 150 ? r.body.slice(0, 150) + '…' : r.body}</p>
              )}
            </button>
          ))}
        </section>
      ))}
      <div className={s.actions}>
        {offset > 0 && (
          <button className={s.button} onClick={() => setOffset((n) => Math.max(0, n - 50))}>
            Newer
          </button>
        )}
        {query.data?.hasMore && (
          <button className={s.button} onClick={() => setOffset((n) => n + 50)}>
            Older
          </button>
        )}
      </div>
      {record && (
        <Sheet title={record.title} close={() => setRecord(null)}>
          <p className={s.subtle}>{record.day}</p>
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {record.body || 'No note content.'}
          </p>
        </Sheet>
      )}
    </div>
  );
}
