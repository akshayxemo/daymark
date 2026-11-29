import { MutationObserver, QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { TaskSummary } from './types';
import { taskCompletionOptions } from './task-completion';

const task = { id: 'one', statusId: 'open', status: { countsAsCompleted: false } } as TaskSummary;
const saved = { ...task, statusId: 'done', status: { ...task.status, countsAsCompleted: true } };

function setup(save: () => Promise<TaskSummary>) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false, gcTime: 0 }, queries: { gcTime: 0 } },
  });
  client.setQueryData(['tasks', { completed: false }], { items: [task], total: 1 });
  const notify = vi.fn();
  const refresh = vi.fn().mockResolvedValue(undefined);
  const observer = new MutationObserver(
    client,
    taskCompletionOptions(client, task.id, notify, refresh, save),
  );
  return { client, observer, notify, refresh };
}

describe('task completion feedback', () => {
  it('does not keep controls pending while background reports refresh', async () => {
    const { client, observer, refresh } = setup(async () => saved);
    refresh.mockImplementation(() => new Promise(() => {}));
    await expect(observer.mutate({ statusId: 'done', done: true })).resolves.toEqual(saved);
    expect(observer.getCurrentResult().isSuccess).toBe(true);
    client.clear();
  });
  it('exposes the checked pending intent before a slow response, then commits the saved task', async () => {
    let resolve!: (task: TaskSummary) => void;
    const response = new Promise<TaskSummary>((done) => {
      resolve = done;
    });
    const { client, observer, notify, refresh } = setup(() => response);
    const result = observer.mutate({ statusId: 'done', done: true });
    await vi.waitFor(() => expect(observer.getCurrentResult().isPending).toBe(true));
    const pending = client
      .getMutationCache()
      .findAll({ mutationKey: ['task-completion', task.id], status: 'pending' });
    expect(pending[0]?.state.variables).toEqual({ statusId: 'done', done: true });
    expect(notify).not.toHaveBeenCalled();
    resolve(saved);
    await result;
    expect(client.getQueryData(['tasks', { completed: false }])).toEqual({
      items: [saved],
      total: 1,
    });
    expect(notify).toHaveBeenCalledWith('Task completed');
    expect(refresh).toHaveBeenCalledOnce();
    client.clear();
  });

  it('restores the confirmed status on failure and allows a retry', async () => {
    const { client, observer, notify } = setup(async () => {
      throw new Error('offline');
    });
    await expect(observer.mutate({ statusId: 'done', done: true })).rejects.toThrow('offline');
    expect(client.isMutating({ mutationKey: ['task-completion', task.id] })).toBe(0);
    expect(client.getQueryData(['tasks', { completed: false }])).toEqual({
      items: [task],
      total: 1,
    });
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('not saved'));
    client.clear();
  });

  it('does not insert a saved task into a different filter or destroy task details', async () => {
    const { client, observer } = setup(async () => saved);
    const other = { ...task, id: 'other' };
    client.setQueryData(['tasks', { projectId: 'other-project' }], { items: [other], total: 1 });
    client.setQueryData(['task', task.id], { ...task, timeline: ['kept'] });
    await observer.mutate({ statusId: 'done', done: true });
    expect(client.getQueryData(['tasks', { projectId: 'other-project' }])).toEqual({
      items: [other],
      total: 1,
    });
    expect(client.getQueryData(['task', task.id])).toMatchObject({
      statusId: 'done',
      timeline: ['kept'],
    });
    client.clear();
  });
});
