import type { QueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { TaskDetail, TaskSummary } from './types';

export type CompletionIntent = { statusId: string; done: boolean };
type TaskList = { items: TaskSummary[]; total: number };

export function replaceSavedTask(list: TaskList | undefined, saved: TaskSummary) {
  return list
    ? { ...list, items: list.items.map((task) => (task.id === saved.id ? saved : task)) }
    : list;
}

export function taskCompletionOptions(
  client: QueryClient,
  taskId: string,
  notify: (message: string) => void,
  invalidate: () => Promise<unknown>,
  save = (statusId: string) => api.post<TaskSummary>(`/tasks/${taskId}/status`, { statusId }),
) {
  return {
    mutationKey: ['task-completion', taskId],
    mutationFn: (intent: CompletionIntent) => save(intent.statusId),
    onMutate: async () => {
      await client.cancelQueries({ queryKey: ['tasks'] });
    },
    onSuccess: (saved: TaskSummary, intent: CompletionIntent) => {
      // Keep the row until its filtered list refreshes. The in-flight intent
      // provides instant feedback without changing unrelated cached records.
      client.setQueriesData<TaskList>({ queryKey: ['tasks'] }, (list) =>
        replaceSavedTask(list, saved),
      );
      client.setQueryData<TaskDetail>(['task', taskId], (detail) =>
        detail ? { ...detail, ...saved } : detail,
      );
      notify(intent.done ? 'Task completed' : 'Task reopened');
      void invalidate().catch(() => {});
    },
    onError: () => {
      // No speculative cache writes to undo: dropping the pending intent
      // reveals the last confirmed status, even during concurrent completions.
      notify('Change not saved. Your previous status has been restored. Please retry.');
      void invalidate().catch(() => {});
    },
  };
}
