'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, SlidersHorizontal, ChevronDown } from 'lucide-react';
import { api } from '@/lib/api/client';
import { useApp } from '../app/context';
import type { TodayFeed } from '@/server/modules/tracker/service';
import type { TaskSummary } from '@/lib/api/types';
import { TaskBucket, TaskRow } from './tasks';
import { CaptureSheet } from './capture';
import { Sheet, ErrorText, Loading, duration } from './shared';
import s from './tracker.module.css';
import { cacheSavedTask } from './cache';

export function Today({ initial }: { initial?: TodayFeed }) {
  const app = useApp();
  const params = useSearchParams();
  const client = useQueryClient();
  const [title, setTitle] = useState('');
  const [capture, setCapture] = useState(false);
  const [later, setLater] = useState(params.get('panel') === 'later');
  const [earlier, setEarlier] = useState(false);
  const [done, setDone] = useState(false);
  const [more, setMore] = useState(false);
  const query = useQuery({
    queryKey: ['tracker', 'today', app.workspaceId],
    queryFn: () => api.get<TodayFeed>('/tracker/today', { workspaceId: app.workspaceId }),
    initialData: (app.workspaceId ?? null) === initial?.workspaceId ? initial : undefined,
    staleTime: 30_000,
  });
  const create = useMutation({
    mutationFn: () =>
      api.post<TaskSummary>('/tasks', {
        title: title.trim(),
        workspaceId:
          app.workspaceId ??
          app.settings.defaultWorkspaceId ??
          app.activeWorkspaces.find((w) => w.kind === 'personal')?.id ??
          app.activeWorkspaces[0]?.id,
        plannedDate: app.today,
      }),
    onSuccess: (saved) => {
      cacheSavedTask(client, saved);
      setTitle('');
      void client.invalidateQueries({ queryKey: ['tracker'] });
      void client.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
  const data = query.data;
  return (
    <div className={s.page}>
      <div className={s.heading}>
        <div>
          <h1>Today</h1>
          <p className={s.subtle}>
            {new Date(app.today + 'T12:00:00').toLocaleDateString('en-GB', {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
            })}
            {data ? ` · ${data.counts.finished} finished · ${duration(data.seconds)} recorded` : ''}
          </p>
        </div>
        <button className={s.button} onClick={() => setLater(true)}>
          Later{data?.counts.later ? ` · ${data.counts.later}` : ''}
        </button>
      </div>
      <div className={s.filters} aria-label="Filter by area">
        {[{ id: 'all', name: 'All' }, ...app.activeWorkspaces].map((w) => (
          <button
            key={w.id}
            className={s.chip}
            aria-pressed={app.workspaceFilter === w.id}
            onClick={() => app.setWorkspaceFilter(w.id)}
          >
            {w.name}
          </button>
        ))}
      </div>
      <div>
        <form
          className={s.capture}
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) create.mutate();
          }}
        >
          <input
            aria-label="What will you work on?"
            placeholder="What will you work on?"
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            disabled={create.isPending}
          />
          <button
            className={`${s.button} ${s.primary}`}
            disabled={!title.trim() || create.isPending}
          >
            {create.isPending ? (
              'Adding…'
            ) : (
              <>
                <Plus size={18} />
                Add
              </>
            )}
          </button>
          <button
            type="button"
            className={s.icon}
            aria-label="Add with optional details"
            onClick={() => setCapture(true)}
          >
            <SlidersHorizontal size={18} />
          </button>
        </form>
        <ErrorText error={create.error} />
      </div>
      <section aria-label="Today’s work">
        {create.isPending && (
          <div className={s.row} aria-busy="true">
            <span className={s.check}>
              <span />
            </span>
            <div className={s.taskTitle}>
              <strong>{title}</strong>
              <small>Adding…</small>
            </div>
          </div>
        )}
        {query.isLoading ? (
          <Loading />
        ) : (
          <>
            <ErrorText error={query.error} />
            {data?.tasks.items.map((task) => (
              <TaskRow key={task.id} task={task} />
            ))}
            {data?.tasks.total === 0 && (
              <p className={s.empty}>
                A little room to begin.
                <br />
                Add one thing you want to work on.
              </p>
            )}
            {data && data.tasks.total > 50 && (
              <details className={s.disclosure} onToggle={(e) => setMore(e.currentTarget.open)}>
                <summary>More for today · {data.tasks.total - 50}</summary>
                {more && <TaskBucket bucket="today" initialOffset={50} key={app.workspaceFilter} />}
              </details>
            )}
          </>
        )}
      </section>
      {!!data?.counts.earlier && (
        <details
          className={s.disclosure}
          open={earlier}
          onToggle={(e) => setEarlier(e.currentTarget.open)}
        >
          <summary>
            <ChevronDown size={16} />
            Earlier unfinished · {data.counts.earlier}
          </summary>
          {earlier && <TaskBucket bucket="earlier" key={app.workspaceFilter} />}
        </details>
      )}
      {!!data?.counts.finished && (
        <details
          className={s.disclosure}
          open={done}
          onToggle={(e) => setDone(e.currentTarget.open)}
        >
          <summary>
            <ChevronDown size={16} />
            Done today · {data.counts.finished}
          </summary>
          {done && <TaskBucket bucket="finished" key={app.workspaceFilter} />}
        </details>
      )}
      {data && <DailyNote key={data.today} data={data} />}
      {capture && <CaptureSheet title={title} close={() => setCapture(false)} />}
      {later && (
        <Sheet title="Later" close={() => setLater(false)}>
          <p className={s.subtle}>Unscheduled and future work. Pick a date when you’re ready.</p>
          <TaskBucket bucket="later" key={app.workspaceFilter} />
        </Sheet>
      )}
    </div>
  );
}
function DailyNote({ data }: { data: TodayFeed }) {
  const [note, setNote] = useState(data.review?.notes ?? '');
  const [saved, setSaved] = useState(data.review?.notes ?? '');
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: () => api.put('/reviews', { reviewDate: data.today, notes: note }),
    onSuccess: () => {
      setSaved(note);
      void client.invalidateQueries({ queryKey: ['tracker'] });
    },
  });
  return (
    <section className={s.note}>
      <h2>A note for today</h2>
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <textarea
          aria-label="Daily note"
          placeholder="Anything you’d like to remember. Optional."
          value={note}
          maxLength={20000}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className={s.actions}>
          <button className={s.button} disabled={note === saved || save.isPending}>
            {save.isPending ? 'Saving…' : note === saved ? 'Saved' : 'Save note'}
          </button>
        </div>
        <ErrorText error={save.error} />
      </form>
    </section>
  );
}
