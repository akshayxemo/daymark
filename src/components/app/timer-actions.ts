'use client';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api/client';
import { keys, useTimer } from '@/lib/api/queries';
import type { TimerState } from '@/lib/api/types';
import { useApp } from './context';

type StopIntent = {
  sessionId: string;
  requestedAt: string;
  description?: string;
  frozen: TimerState;
};
const intentKey = ['timer-stop-intent'] as const;
const mutationKey = ['timer-action'] as const;

/** One pending stop shared across every timer control. Lost responses can be
 * retried against the same session without stopping a newer session. */
export function useTimerActions() {
  const { toast } = useApp();
  const client = useQueryClient();
  const timer = useTimer();
  const pending = useQuery<StopIntent | null>({
    queryKey: intentKey,
    queryFn: () => null,
    enabled: false,
    initialData: null,
  });
  const busy = useIsMutating({ mutationKey }) > 0;
  const action = useMutation({
    mutationKey,
    scope: { id: 'timer-actions' },
    mutationFn: async (input: { action: string; body?: unknown }) => {
      if (input.action === 'stop')
        return (await api.post<{ state: TimerState }>('/time/timer/stop', input.body)).state;
      return api.post<TimerState>(`/time/timer/${input.action}`, input.body);
    },
    onSuccess: (state, input) => {
      client.setQueryData(keys.timer, state);
      if (input.action === 'stop') client.setQueryData(intentKey, null);
      toast(
        input.action === 'stop'
          ? 'Session saved'
          : input.action === 'start'
            ? 'Timer started'
            : input.action === 'cancel'
              ? 'Timer discarded'
              : input.action === 'pause'
                ? 'Timer paused'
                : 'Timer resumed',
      );
      const prefixes =
        input.action === 'start'
          ? ['tasks', 'task', 'activity', 'bootstrap']
          : ['time', 'task', 'analytics', 'activity'];
      prefixes.push('tracker', 'tasks');
      void Promise.all(
        prefixes.map((prefix) => client.invalidateQueries({ queryKey: [prefix] })),
      ).catch(() => {});
    },
    onError: (error, input) => {
      if (
        input.action === 'stop' &&
        !(error instanceof ApiError && error.status >= 400 && error.status < 500)
      ) {
        toast('Session not confirmed saved. Press Stop again to retry.');
      } else {
        client.setQueryData(intentKey, null);
        void client.invalidateQueries({ queryKey: keys.timer });
        toast(error.message || 'Could not save. Please try again.');
      }
    },
  });
  const run = (name: string, body?: unknown) => {
    if (busy) return;
    if (client.getQueryData<StopIntent | null>(intentKey)) {
      toast('Retry Stop to save your previous session first.');
      return;
    }
    action.mutate({ action: name, body });
  };
  const stop = (description?: string) => {
    if (busy) return;
    let intent = client.getQueryData<StopIntent | null>(intentKey);
    const state = client.getQueryData<TimerState>(keys.timer);
    if (!intent) {
      if (!state?.active) return;
      const now = Date.now();
      const sinceResponse = Math.max(
        0,
        now - (client.getQueryState(keys.timer)?.dataUpdatedAt ?? now),
      );
      const elapsed =
        state.active.elapsedSeconds +
        (state.active.status === 'running' ? Math.floor(sinceResponse / 1000) : 0);
      const requestedAt = new Date(Date.parse(state.serverTime) + sinceResponse).toISOString();
      intent = {
        sessionId: state.active.sessionId,
        requestedAt,
        description,
        frozen: {
          ...state,
          serverTime: new Date(now).toISOString(),
          active: { ...state.active, status: 'paused', elapsedSeconds: elapsed },
        },
      };
      client.setQueryData(intentKey, intent);
    }
    action.mutate({
      action: 'stop',
      body: {
        sessionId: intent.sessionId,
        requestedAt: intent.requestedAt,
        description: intent.description,
      },
    });
  };
  return {
    state: pending.data?.frozen ?? timer.data,
    isLoading: timer.isLoading,
    busy,
    saving: Boolean(pending.data) && busy,
    needsRetry: Boolean(pending.data) && !busy,
    start: (taskId: string, extra?: { phaseId?: string | null; description?: string }) =>
      run('start', { taskId, ...extra }),
    pause: () => run('pause'),
    resume: () => run('resume'),
    toggle: () => run(timer.data?.active?.status === 'running' ? 'pause' : 'resume'),
    stop,
    cancel: () => run('cancel'),
  };
}
