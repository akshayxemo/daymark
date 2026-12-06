'use client';
import { useState } from 'react';
import { Check, CalendarDays, Play } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { useTasks } from '@/lib/api/queries';
import type { TaskSummary } from '@/lib/api/types';
import { useApp } from '../app/context';
import { useTimerActions } from '../app/timer-actions';
import { useCompletion } from './completion';
import { ErrorText, Loading, Sheet, duration } from './shared';
import s from './tracker.module.css';

export function TaskRow({ task }: { task: TaskSummary }) {
  const app = useApp();
  const completion = useCompletion();
  const timer = useTimerActions();
  const [schedule, setSchedule] = useState(false);
  const [date, setDate] = useState(task.plannedDate ?? app.today);
  const client = useQueryClient();
  const busy = completion.pending === task.id;
  const done = busy ? !task.status.countsAsCompleted : task.status.countsAsCompleted;
  const plan = useMutation({
    mutationFn: (value: string | null) =>
      api.post(`/tasks/${task.id}/plan`, { plannedDate: value }),
    onSuccess: () => {
      setSchedule(false);
      void client.invalidateQueries({ queryKey: ['tracker'] });
      void client.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
  return (
    <>
      <div className={s.row}>
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-busy={busy}
          disabled={busy || !!task.archivedAt}
          aria-label={`${done ? 'Reopen' : 'Finish'} ${task.title}`}
          className={s.check}
          onClick={() => completion.finish(task)}
        >
          <span>{done && <Check size={16} />}</span>
        </button>
        <button
          className={`${s.taskTitle} ${done ? s.done : ''}`}
          onClick={() => app.openTask(task.id)}
        >
          <strong>{task.title}</strong>
          <small>
            {busy
              ? 'Saving…'
              : [
                  task.projectName ?? app.workspaceLabel(task.workspaceId),
                  (task.recordedSeconds ?? 0) > 0
                    ? `${duration(task.recordedSeconds!)} recorded`
                    : task.status.countsAsCompleted
                      ? 'Time unrecorded'
                      : task.estimatedMinutes != null
                        ? `${task.estimatedMinutes} min estimate`
                        : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
          </small>
        </button>
        {!done && (
          <>
            <button
              className={s.icon}
              aria-label={`Schedule ${task.title}`}
              onClick={() => setSchedule(true)}
            >
              <CalendarDays size={18} />
            </button>
            <button
              className={s.icon}
              disabled={timer.busy || !!timer.state?.active}
              aria-label={`Start timer for ${task.title}`}
              onClick={() => timer.start(task.id)}
            >
              <Play size={18} />
            </button>
          </>
        )}
      </div>
      {schedule && (
        <Sheet
          title="When will you work on it?"
          close={() => setSchedule(false)}
          busy={plan.isPending}
        >
          <form
            className={s.stack}
            onSubmit={(e) => {
              e.preventDefault();
              plan.mutate(date);
            }}
          >
            <label className={s.field}>
              Date
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <ErrorText error={plan.error} />
            <div className={s.actions}>
              <button className={`${s.button} ${s.primary}`} disabled={plan.isPending}>
                Save date
              </button>
              <button
                type="button"
                className={s.button}
                disabled={plan.isPending}
                onClick={() => plan.mutate(app.today)}
              >
                Today
              </button>
              <button
                type="button"
                className={s.button}
                disabled={plan.isPending}
                onClick={() => plan.mutate(null)}
              >
                Someday
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </>
  );
}

export function TaskBucket({
  bucket,
  initialOffset = 0,
}: {
  bucket: 'today' | 'earlier' | 'later' | 'finished';
  initialOffset?: number;
}) {
  const app = useApp();
  const [offset, setOffset] = useState(initialOffset);
  const query = useTasks({
    bucket,
    day: app.today,
    timezone: app.settings.timezone,
    workspaceId: app.workspaceId,
    limit: 50,
    offset,
    sort: 'planned',
    order: 'asc',
  });
  return (
    <div className={s.stack}>
      {query.isLoading && <Loading />}
      <ErrorText error={query.error} />
      {query.data?.items.map((task) => (
        <TaskRow key={task.id} task={task} />
      ))}
      {query.data?.total === 0 && <p className={s.empty}>Nothing here.</p>}
      <div className={s.actions}>
        {offset > initialOffset && (
          <button
            className={s.button}
            onClick={() => setOffset((n) => Math.max(initialOffset, n - 50))}
          >
            Previous
          </button>
        )}
        {query.data && offset + 50 < query.data.total && (
          <button className={s.button} onClick={() => setOffset((n) => n + 50)}>
            More tasks
          </button>
        )}
      </div>
    </div>
  );
}
