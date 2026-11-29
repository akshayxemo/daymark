'use client';
import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useInvalidate } from '@/lib/api/queries';
import type { TaskSummary } from '@/lib/api/types';
import { taskCompletionOptions, type CompletionIntent } from '@/lib/api/task-completion';
import { useApp, useStatusHelpers } from './context';

export function useTaskCompletion(task: TaskSummary) {
  const app = useApp();
  const helpers = useStatusHelpers();
  const client = useQueryClient();
  const invalidate = useInvalidate();
  const mutationKey = ['task-completion', task.id];
  // A task can be visible in more than one card. Share its in-flight intent.
  const intents = useMutationState<CompletionIntent>({
    filters: { mutationKey, status: 'pending' },
    select: (mutation) => mutation.state.variables as CompletionIntent,
  });
  const pending = intents.at(-1);
  const mutation = useMutation(
    taskCompletionOptions(client, task.id, app.toast, () => invalidate('tasks')),
  );
  const done = pending?.done ?? task.status.countsAsCompleted;
  const target = task.status.countsAsCompleted
    ? helpers.reopenStatus(task.workspaceId)
    : helpers.completedStatus(task.workspaceId);
  return {
    done,
    busy: Boolean(pending) || mutation.isPending,
    disabled: !target || Boolean(task.archivedAt) || Boolean(pending) || mutation.isPending,
    error: mutation.error,
    toggle: () => {
      if (!target || client.isMutating({ mutationKey }) || task.archivedAt) return;
      mutation.mutate({ statusId: target.id, done: !task.status.countsAsCompleted });
    },
  };
}

export function TaskCompletionCheckbox({
  task,
  completion,
}: {
  task: TaskSummary;
  completion: ReturnType<typeof useTaskCompletion>;
}) {
  return (
    <span className="completion-control">
      <button
        type="button"
        role="checkbox"
        aria-checked={completion.done}
        aria-busy={completion.busy}
        aria-label={`${completion.done ? 'Reopen' : 'Complete'} ${task.title}`}
        className={`task-check ${completion.done ? 'checked' : ''} ${completion.busy ? 'is-saving' : ''}`}
        disabled={completion.disabled}
        onClick={completion.toggle}
      >
        {completion.done && <Check size={13} />}
      </button>
      <span className="sr-only" role="status">
        {completion.busy
          ? 'Saving task status…'
          : completion.error
            ? 'Task status not saved. Please retry.'
            : ''}
      </span>
    </span>
  );
}
