'use client';
import { ChevronRight, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { TaskSummary } from '@/lib/api/types';
import { useApp } from './context';
import { TaskCompletionCheckbox, useTaskCompletion } from './task-completion';
import { EmptyState, ErrorNote } from './shared';
import { useTimerActions } from './timer-actions';

/** Everyday tasks do not need priority columns, estimates or chart dependencies. */
export function PersonalTaskList({ tasks, empty }: { tasks: TaskSummary[]; empty: string }) {
  const app = useApp();
  const timer = useTimerActions();
  return (
    <div className="personal-task-list">
      {tasks.map((task) => (
        <PersonalTask key={task.id} task={task} timer={timer} />
      ))}
      {!tasks.length && (
        <EmptyState
          action={
            <Button variant="outline" onClick={() => app.openCreate()}>
              Add a task
            </Button>
          }
        >
          {empty}
        </EmptyState>
      )}
    </div>
  );
}

function PersonalTask({
  task,
  timer,
}: {
  task: TaskSummary;
  timer: ReturnType<typeof useTimerActions>;
}) {
  const app = useApp();
  const completion = useTaskCompletion(task);
  const done = completion.done;
  return (
    <div className={`personal-task ${done ? 'task-done' : ''}`}>
      <TaskCompletionCheckbox task={task} completion={completion} />
      <button
        className="personal-task-name"
        aria-label={`Open ${task.title}`}
        onClick={() => app.openTask(task.id)}
      >
        <strong>{task.title}</strong>
        <small>
          {task.projectName ?? 'No project'} · {completion.busy ? 'Saving…' : task.status.name}
          {task.plannedDate && (
            <>
              {' '}
              · <time dateTime={task.plannedDate}>{task.plannedDate}</time>
            </>
          )}
          {task.archivedAt ? ' · Archived' : ''}
        </small>
      </button>
      {!done && !task.archivedAt && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Track ${task.title}`}
          disabled={timer.busy || timer.needsRetry || timer.state?.active?.task.id === task.id}
          onClick={() => timer.start(task.id)}
        >
          <Play size={16} />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Task details for ${task.title}`}
        onClick={() => app.openTask(task.id)}
      >
        <ChevronRight size={16} />
      </Button>
      <ErrorNote error={completion.error} />
    </div>
  );
}
