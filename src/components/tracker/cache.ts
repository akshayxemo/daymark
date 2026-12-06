import type { QueryClient } from '@tanstack/react-query';
import type { TaskDetail, TaskSummary } from '@/lib/api/types';
import type { TodayFeed } from '@/server/modules/tracker/service';
import { replaceSavedTask } from '@/lib/api/task-completion';

/** Apply confirmed writes before background queries settle. */
export function cacheSavedTask(client: QueryClient, saved: TaskSummary) {
  client.setQueriesData<{ items: TaskSummary[]; total: number }>({ queryKey: ['tasks'] }, (list) =>
    replaceSavedTask(list, saved),
  );
  client.setQueriesData<TodayFeed>({ queryKey: ['tracker', 'today'] }, (feed) => {
    if (!feed) return feed;
    const present = feed.tasks.items.some((t) => t.id === saved.id);
    const belongs =
      !saved.status.countsAsCompleted &&
      !saved.archivedAt &&
      saved.plannedDate === feed.today &&
      (!feed.workspaceId || feed.workspaceId === saved.workspaceId);
    const items = feed.tasks.items.filter((t) => t.id !== saved.id);
    if (belongs) items.unshift(saved);
    return {
      ...feed,
      tasks: {
        items,
        total: feed.tasks.total + (belongs && !present ? 1 : !belongs && present ? -1 : 0),
      },
    };
  });
  client.setQueryData<TaskDetail>(['task', saved.id], (old) =>
    old ? { ...old, ...saved, trackedSeconds: saved.recordedSeconds ?? old.trackedSeconds } : old,
  );
}
