import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import type { TaskSummary } from '@/lib/api/types';
import type { TodayFeed } from '@/server/modules/tracker/service';
import { cacheSavedTask } from './cache';
const open = {
  id: 'task',
  workspaceId: 'personal',
  plannedDate: '2026-12-06',
  archivedAt: null,
  status: { countsAsCompleted: false },
} as TaskSummary;
describe('confirmed task cache', () => {
  it('removes finished work immediately without waiting for reports, and preserves other areas', () => {
    const client = new QueryClient();
    const feed = {
      today: '2026-12-06',
      workspaceId: null,
      tasks: { items: [open], total: 1 },
    } as TodayFeed;
    client.setQueryData(['tracker', 'today', undefined], feed);
    client.setQueryData(['tasks', {}], { items: [open], total: 1 });
    cacheSavedTask(client, {
      ...open,
      status: { ...open.status, countsAsCompleted: true },
      recordedSeconds: 1800,
    });
    expect(
      client.getQueryData<TodayFeed>(['tracker', 'today', undefined])?.tasks.items,
    ).toHaveLength(0);
    expect(
      client.getQueryData<{ items: TaskSummary[] }>(['tasks', {}])?.items[0].status
        .countsAsCompleted,
    ).toBe(true);
    client.setQueryData(['tracker', 'today', 'office'], {
      ...feed,
      workspaceId: 'office',
      tasks: { items: [], total: 0 },
    });
    cacheSavedTask(client, open);
    expect(
      client.getQueryData<TodayFeed>(['tracker', 'today', 'office'])?.tasks.items,
    ).toHaveLength(0);
    expect(
      client.getQueryData<TodayFeed>(['tracker', 'today', undefined])?.tasks.items,
    ).toHaveLength(1);
    client.clear();
  });
});
