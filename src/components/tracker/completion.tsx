'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api/client';
import type { TaskSummary, TimerState } from '@/lib/api/types';
import type { CompleteTaskInput } from '@/lib/validation/completion';
import { useApp, useStatusHelpers } from '../app/context';
import { ErrorText, Sheet } from './shared';
import s from './tracker.module.css';
import { cacheSavedTask } from './cache';

type Intent = { task: TaskSummary; input: CompleteTaskInput };
const CompletionContext = createContext<{
  finish: (task: TaskSummary) => void;
  pending: string | null;
}>({ finish: () => {}, pending: null });
export const useCompletion = () => useContext(CompletionContext);
export function CompletionProvider({ children }: { children: ReactNode }) {
  const app = useApp();
  const helpers = useStatusHelpers();
  const client = useQueryClient();
  const storageKey = `daymark.pending-completion:${app.settings.userId}`;
  const [task, setTask] = useState<TaskSummary | null>(null);
  const [minutes, setMinutes] = useState('');
  const [date, setDate] = useState(app.today);
  const [retry, setRetry] = useState<Intent | null>(null);
  const intent = useRef<Intent | null>(null);
  const refresh = () => {
    for (const key of ['tracker', 'tasks', 'task', 'timer'])
      void client.invalidateQueries({ queryKey: [key] });
  };
  const save = useMutation({
    mutationKey: ['tracker-completion'],
    mutationFn: async (value: Intent) => {
      intent.current = value;
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(value));
      } catch {}
      return api.post<TaskSummary>(`/tasks/${value.task.id}/complete`, value.input);
    },
    onMutate: (value) => {
      const timer = client.getQueryData<TimerState>(['timer']);
      if (timer?.active?.task.id === value.task.id) {
        const since = Math.max(
          0,
          Date.now() - (client.getQueryState(['timer'])?.dataUpdatedAt ?? Date.now()),
        );
        client.setQueryData(['timer'], {
          ...timer,
          active: {
            ...timer.active,
            status: 'paused',
            elapsedSeconds:
              timer.active.elapsedSeconds +
              (timer.active.status === 'running' ? Math.floor(since / 1000) : 0),
          },
        });
      }
    },
    onSuccess: (saved) => {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {}
      setRetry(null);
      setTask(null);
      intent.current = null;
      cacheSavedTask(client, saved);
      const timer = client.getQueryData<TimerState>(['timer']);
      if (timer?.active?.task.id === saved.id)
        client.setQueryData(['timer'], { ...timer, active: null });
      refresh();
      app.toast('Finished. You can adjust time in task details.');
    },
    onError: (error) => {
      setRetry(intent.current);
      setTask(intent.current?.task ?? null);
      if (error instanceof ApiError && error.status === 409) {
        try {
          sessionStorage.removeItem(storageKey);
        } catch {}
      }
      refresh();
    },
  });
  const reopen = useMutation({
    mutationFn: (value: TaskSummary) =>
      api.post<TaskSummary>(`/tasks/${value.id}/status`, {
        statusId: helpers.reopenStatus(value.workspaceId)?.id,
      }),
    onSuccess: (saved) => {
      cacheSavedTask(client, saved);
      refresh();
      app.toast('Reopened. Recorded time was kept.');
    },
  });
  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(() => {
      if (!alive) return;
      try {
        const value = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') as Intent | null;
        if (value?.task?.id && value.input?.requestId) {
          setRetry(value);
          setTask(value.task);
          setMinutes(String(value.input.minutes ?? ''));
          setDate(value.input.workDate ?? app.today);
        }
      } catch {}
    });
    return () => {
      alive = false;
    };
  }, [app.today, storageKey]);
  const finish = (value: TaskSummary) => {
    if (save.isPending || reopen.isPending) return;
    if (retry && retry.task.id !== value.id) {
      setTask(retry.task);
      app.toast('Resolve the previous save first.');
      return;
    }
    if (value.status.countsAsCompleted) {
      reopen.mutate(value);
      return;
    }
    save.reset();
    setRetry(null);
    setMinutes('');
    setDate(app.today);
    const timer = client.getQueryData<TimerState>(['timer']);
    if ((value.recordedSeconds ?? 0) > 0 || timer?.active?.task.id === value.id) {
      const since = Math.max(
        0,
        Date.now() - (client.getQueryState(['timer'])?.dataUpdatedAt ?? Date.now()),
      );
      save.mutate({
        task: value,
        input: {
          requestId: crypto.randomUUID(),
          timeChoice: 'existing',
          requestedAt: new Date(
            Date.parse(timer?.serverTime ?? new Date().toISOString()) + since,
          ).toISOString(),
        },
      });
    } else setTask(value);
  };
  const close = () => {
    if (save.isPending) return;
    setTask(null);
    save.reset();
  };
  const review = async () => {
    if (!task) return;
    const current = await api.get<TaskSummary>(`/tasks/${task.id}`);
    setRetry(null);
    intent.current = null;
    save.reset();
    try {
      sessionStorage.removeItem(storageKey);
    } catch {}
    if (current.status.countsAsCompleted) {
      setTask(null);
      app.openTask(current.id);
      app.toast('Already finished. Review or adjust the recorded time here.');
    } else setTask(current);
    setMinutes('');
  };
  const submit = (choice: 'manual' | 'unrecorded' | 'existing') => {
    if (!task) return;
    save.mutate({
      task,
      input: {
        requestId: crypto.randomUUID(),
        timeChoice: choice,
        ...(choice === 'manual' ? { minutes: Number(minutes), workDate: date } : {}),
      },
    });
  };
  const conflict = save.error instanceof ApiError && save.error.status === 409;
  return (
    <CompletionContext.Provider
      value={{
        finish,
        pending: save.isPending
          ? (save.variables?.task.id ?? null)
          : reopen.isPending
            ? (reopen.variables?.id ?? null)
            : null,
      }}
    >
      {children}
      {task && (
        <Sheet
          title={retry ? 'Finish saving your task' : 'How long did this take?'}
          close={close}
          busy={save.isPending}
        >
          <form
            className={s.stack}
            onSubmit={(e) => {
              e.preventDefault();
              submit('manual');
            }}
          >
            <p>{task.title}</p>
            {retry && (
              <p className={s.subtle}>
                {retry.input.timeChoice === 'manual'
                  ? `${retry.input.minutes} minutes · ${retry.input.workDate}`
                  : retry.input.timeChoice === 'existing'
                    ? 'Use recorded time'
                    : 'Leave time unrecorded'}
              </p>
            )}
            {task.estimatedMinutes != null && (
              <p className={s.subtle}>Estimate: {task.estimatedMinutes} minutes</p>
            )}
            {!retry && !(task.recordedSeconds ?? 0) && (
              <>
                <label className={s.field}>
                  Actual time (minutes)
                  <input
                    autoFocus
                    required
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max="1440"
                    step="1"
                    value={minutes}
                    onChange={(e) => setMinutes(e.target.value)}
                    disabled={save.isPending}
                  />
                </label>
                <div className={s.filters}>
                  {[
                    ...new Set([
                      15,
                      30,
                      60,
                      ...(task.estimatedMinutes && task.estimatedMinutes <= 1440
                        ? [task.estimatedMinutes]
                        : []),
                    ]),
                  ]
                    .sort((a, b) => a - b)
                    .map((n) => (
                      <button
                        type="button"
                        className={s.chip}
                        aria-pressed={Number(minutes) === n}
                        key={n}
                        onClick={() => setMinutes(String(n))}
                        disabled={save.isPending}
                      >
                        {n} min
                      </button>
                    ))}
                </div>
                <label className={s.field}>
                  Work date
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    disabled={save.isPending}
                  />
                </label>
              </>
            )}
            <ErrorText error={save.error ?? reopen.error} />
            {conflict ? (
              <button
                type="button"
                className={s.button}
                onClick={() => void review().catch((e) => app.toast(e.message))}
              >
                Review current task and time
              </button>
            ) : retry ? (
              <button
                type="button"
                className={`${s.button} ${s.primary}`}
                disabled={save.isPending}
                onClick={() => save.mutate(retry)}
              >
                {save.isPending ? 'Saving…' : 'Retry the same save'}
              </button>
            ) : (task.recordedSeconds ?? 0) > 0 ? (
              <button
                type="button"
                className={`${s.button} ${s.primary}`}
                disabled={save.isPending || task.status.countsAsCompleted}
                onClick={() => submit('existing')}
              >
                {task.status.countsAsCompleted
                  ? 'Already finished'
                  : save.isPending
                    ? 'Saving…'
                    : 'Finish with recorded time'}
              </button>
            ) : (
              <div className={s.actions}>
                <button className={`${s.button} ${s.primary}`} disabled={save.isPending}>
                  {save.isPending ? 'Saving…' : 'Save and finish'}
                </button>
                <button
                  type="button"
                  className={s.button}
                  disabled={save.isPending}
                  onClick={() => submit('unrecorded')}
                >
                  Not sure
                </button>
              </div>
            )}
            <p className={s.subtle}>
              {retry
                ? 'Your save can be retried safely without adding time twice.'
                : 'Not sure leaves the time unrecorded. You can add it later.'}
            </p>
          </form>
        </Sheet>
      )}
    </CompletionContext.Provider>
  );
}
