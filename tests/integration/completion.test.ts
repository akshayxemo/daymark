import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { taskCompletions, tasks } from '../../src/server/db/schema';
import { completeTask } from '../../src/server/modules/tasks/completion';
import {
  changeTaskStatus,
  createTask,
  getTaskDetail,
  updateTask,
} from '../../src/server/modules/tasks/service';
import {
  createTimeEntry,
  getTimerState,
  pauseTimer,
  startTimer,
  updateTimeEntry,
} from '../../src/server/modules/time/service';
import { historyFeed, insightsFeed, todayFeed } from '../../src/server/modules/tracker/service';
import { getWorkspaceConfiguration } from '../../src/server/modules/workspaces/service';
import { upsertDailyReview } from '../../src/server/modules/journal/service';
import { exportUserData } from '../../src/server/modules/data/export';
import { createTestUser, createTestWorkspace, testDb } from './helpers';

async function setup(estimate: number | null = 45) {
  const owner = await createTestUser();
  const workspace = await createTestWorkspace(owner.id);
  const task = await createTask(testDb(), owner.id, {
    title: 'A small step',
    workspaceId: workspace.id,
    description: '',
    priority: 'medium',
    estimatedMinutes: estimate,
    plannedDate: '2026-12-06',
  });
  return { owner, workspace, task };
}
const manual = (minutes = 30) => ({
  requestId: randomUUID(),
  timeChoice: 'manual' as const,
  minutes,
  workDate: '2026-12-06',
});
afterEach(() => vi.useRealTimers());
describe('atomic task completion', () => {
  it.each([30, 60])('records %i actual minutes independently of the estimate', async (minutes) => {
    const { owner, task } = await setup();
    const result = await completeTask(testDb(), owner.id, task.id, manual(minutes));
    expect(result.status.countsAsCompleted).toBe(true);
    expect(result.recordedSeconds).toBe(minutes * 60);
    const [receipt] = await testDb()
      .select()
      .from(taskCompletions)
      .where(eq(taskCompletions.taskId, task.id));
    expect(receipt.estimateAtCompletion).toBe(45);
    expect((await getTaskDetail(testDb(), owner.id, task.id)).timeEntries).toHaveLength(1);
  });
  it('deduplicates concurrent retries and preserves completion when reopened', async () => {
    const { owner, workspace, task } = await setup();
    const input = manual();
    await Promise.all([
      completeTask(testDb(), owner.id, task.id, input),
      completeTask(testDb(), owner.id, task.id, input),
    ]);
    expect((await getTaskDetail(testDb(), owner.id, task.id)).timeEntries).toHaveLength(1);
    const config = await getWorkspaceConfiguration(testDb(), owner.id, workspace.id);
    await changeTaskStatus(testDb(), owner.id, task.id, {
      statusId: config.statuses.find((s) => s.isInitial)!.id,
    });
    const retried = await completeTask(testDb(), owner.id, task.id, input);
    expect(retried.status.countsAsCompleted).toBe(false);
    expect(retried.recordedSeconds).toBe(1800);
  });
  it('rejects reuse of a receipt for a different duration', async () => {
    const { owner, task } = await setup();
    const input = manual();
    await completeTask(testDb(), owner.id, task.id, input);
    await expect(
      completeTask(testDb(), owner.id, task.id, { ...input, minutes: 60 }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('keeps Not sure explicitly unrecorded and allows later correction', async () => {
    const { owner, task } = await setup(null);
    await completeTask(testDb(), owner.id, task.id, {
      requestId: randomUUID(),
      timeChoice: 'unrecorded',
    });
    let detail = await getTaskDetail(testDb(), owner.id, task.id);
    expect(detail.timeEntries).toHaveLength(0);
    await createTimeEntry(
      testDb(),
      owner.id,
      {
        taskId: task.id,
        durationMinutes: 20,
        workDate: '2026-12-06',
        description: '',
        allowOverlap: false,
      },
      'UTC',
    );
    detail = await getTaskDetail(testDb(), owner.id, task.id);
    await updateTimeEntry(
      testDb(),
      owner.id,
      detail.timeEntries[0].id,
      { durationMinutes: 25, allowOverlap: false },
      'UTC',
    );
    expect((await getTaskDetail(testDb(), owner.id, task.id)).trackedSeconds).toBe(1500);
  });
  it('requests review if another device added time while the sheet was open', async () => {
    const { owner, task } = await setup();
    await createTimeEntry(
      testDb(),
      owner.id,
      {
        taskId: task.id,
        durationMinutes: 10,
        workDate: '2026-12-06',
        description: '',
        allowOverlap: false,
      },
      'UTC',
    );
    await expect(completeTask(testDb(), owner.id, task.id, manual())).rejects.toMatchObject({
      status: 409,
    });
    const detail = await getTaskDetail(testDb(), owner.id, task.id);
    expect(detail.status.countsAsCompleted).toBe(false);
    expect(detail.timeEntries).toHaveLength(1);
    await completeTask(testDb(), owner.id, task.id, {
      requestId: randomUUID(),
      timeChoice: 'existing',
    });
    expect((await getTaskDetail(testDb(), owner.id, task.id)).trackedSeconds).toBe(600);
  });
  it('allows only one completion from simultaneous devices', async () => {
    const { owner, task } = await setup();
    const results = await Promise.allSettled([
      completeTask(testDb(), owner.id, task.id, manual(30)),
      completeTask(testDb(), owner.id, task.id, manual(60)),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await getTaskDetail(testDb(), owner.id, task.id)).timeEntries).toHaveLength(1);
  });
  it('stops a running timer at the click, excluding delayed processing', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T09:00:00Z'));
    const { owner, task } = await setup();
    await startTimer(testDb(), owner.id, { taskId: task.id });
    vi.setSystemTime(new Date('2026-12-06T09:01:05Z'));
    await completeTask(
      testDb(),
      owner.id,
      task.id,
      { requestId: randomUUID(), timeChoice: 'existing', requestedAt: '2026-12-06T09:01:00Z' },
      new Date('2026-12-06T09:01:05Z'),
    );
    const detail = await getTaskDetail(testDb(), owner.id, task.id);
    expect(detail.trackedSeconds).toBe(60);
    expect((await getTimerState(testDb(), owner.id)).active).toBeNull();
  });
  it('excludes paused intervals when finishing', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T09:00:00Z'));
    const { owner, task } = await setup();
    await startTimer(testDb(), owner.id, { taskId: task.id });
    vi.setSystemTime(new Date('2026-12-06T09:01:00Z'));
    await pauseTimer(testDb(), owner.id);
    vi.setSystemTime(new Date('2026-12-06T10:00:00Z'));
    await completeTask(testDb(), owner.id, task.id, {
      requestId: randomUUID(),
      timeChoice: 'existing',
    });
    expect((await getTaskDetail(testDb(), owner.id, task.id)).trackedSeconds).toBe(60);
  });
  it('does not reveal or mutate another account’s task', async () => {
    const { owner, task } = await setup();
    const other = await createTestUser();
    await expect(completeTask(testDb(), other.id, task.id, manual())).rejects.toMatchObject({
      status: 404,
    });
    expect((await getTaskDetail(testDb(), owner.id, task.id)).timeEntries).toHaveLength(0);
  });
  it('rolls back manual time and audits if completion cannot finish', async () => {
    const { owner, task } = await setup();
    await testDb().update(tasks).set({ archivedAt: new Date() }).where(eq(tasks.id, task.id));
    await expect(completeTask(testDb(), owner.id, task.id, manual())).rejects.toMatchObject({
      status: 409,
    });
    expect((await getTaskDetail(testDb(), owner.id, task.id)).timeEntries).toHaveLength(0);
  });
  it('excludes missing time and keeps the completion estimate snapshot', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T09:00:00Z'));
    const { owner, workspace, task } = await setup();
    await completeTask(testDb(), owner.id, task.id, manual(30));
    await updateTask(testDb(), owner.id, task.id, { estimatedMinutes: 100 });
    const other = await createTask(testDb(), owner.id, {
      title: 'Unknown effort',
      workspaceId: workspace.id,
      description: '',
      priority: 'medium',
      estimatedMinutes: 20,
    });
    await completeTask(testDb(), owner.id, other.id, {
      requestId: randomUUID(),
      timeChoice: 'unrecorded',
    });
    const insights = await insightsFeed(testDb(), owner.id, {
      from: '2026-12-06',
      to: '2026-12-06',
    });
    expect(insights).toMatchObject({
      finished: 2,
      unrecorded: 1,
      compared: 1,
      estimatedMinutes: 45,
      actualSeconds: 1800,
      seconds: 1800,
    });
  });
  it('preserves structured reviews, receipts, and account isolation in history and export', async () => {
    const { owner, task } = await setup();
    await upsertDailyReview(testDb(), owner.id, {
      reviewDate: '2026-12-06',
      notes: 'Remember',
      accomplishments: 'Old review',
    });
    await upsertDailyReview(testDb(), owner.id, {
      reviewDate: '2026-12-06',
      notes: 'Updated note',
    });
    await completeTask(testDb(), owner.id, task.id, manual());
    const history = await historyFeed(testDb(), owner.id, { search: 'Old review' });
    expect(history.items).toHaveLength(1);
    const other = await createTestUser();
    expect((await historyFeed(testDb(), other.id, {})).items).toHaveLength(0);
    const exported = await exportUserData(testDb(), owner.id);
    expect(exported.data.taskCompletions).toHaveLength(1);
    expect((await todayFeed(testDb(), owner.id, {})).review?.notes).toBe('Updated note');
  });
});
