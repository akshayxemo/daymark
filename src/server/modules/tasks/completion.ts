import { and, eq, sql } from 'drizzle-orm';
import type { DbExecutor } from '@/server/db/client';
import { taskCompletions, tasks, taskStatuses } from '@/server/db/schema';
import { withTransaction } from '@/server/db/transaction';
import { ConflictError, NotFoundError } from '@/server/http/errors';
import type { CompleteTaskInput } from '@/lib/validation/completion';
import { lockUserTimer, getActiveSession } from '../time/engine';
import { createTimeEntry, stopTimer } from '../time/service';
import { changeTaskStatus, getTaskSummary } from './service';
import { getUserSettings } from '../users/service';

export async function recordedSeconds(db: DbExecutor, userId: string, taskId: string) {
  const rows = await db.execute<{ seconds: number }>(sql`select (
    coalesce((select sum(duration_seconds) from work_sessions where user_id=${userId} and task_id=${taskId}::uuid and status='completed'),0)
    + coalesce((select sum(duration_seconds) from time_entries where user_id=${userId} and task_id=${taskId}::uuid and deleted_at is null),0)
  )::int as seconds`);
  return Number(rows[0]?.seconds ?? 0);
}

export async function completeTask(
  db: DbExecutor,
  userId: string,
  taskId: string,
  input: CompleteTaskInput,
  receivedAt = new Date(),
) {
  return withTransaction(db, async (tx) => {
    // All timer writers take this lock first. It also serializes completion
    // receipts across tasks and devices without relying on browser state.
    await lockUserTimer(tx, userId);
    const [task] = await tx
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)))
      .for('update');
    if (!task) throw new NotFoundError();
    const fingerprint = JSON.stringify({ taskId, ...input });
    const [receipt] = await tx
      .select()
      .from(taskCompletions)
      .where(
        and(eq(taskCompletions.userId, userId), eq(taskCompletions.requestId, input.requestId)),
      );
    if (receipt) {
      if (receipt.fingerprint !== fingerprint)
        throw new ConflictError(
          'This save identifier was already used. Review the task before saving again.',
        );
      return getTaskSummary(tx, userId, taskId);
    }
    if (task.archivedAt) throw new ConflictError('Restore this task before completing it.');
    const [current] = await tx
      .select()
      .from(taskStatuses)
      .where(eq(taskStatuses.id, task.statusId));
    if (current?.countsAsCompleted)
      throw new ConflictError('This task was already finished on another device. Review its time.');
    const active = await getActiveSession(tx, userId);
    const ownTimer = active?.taskId === taskId ? active : null;
    const seconds = await recordedSeconds(tx, userId, taskId);
    if (input.timeChoice !== 'existing' && (seconds > 0 || ownTimer)) {
      throw new ConflictError(
        'Time was recorded while this form was open. Review the recorded time before finishing.',
        { reviewTime: true },
      );
    }
    if (input.timeChoice === 'existing' && !seconds && !ownTimer)
      throw new ConflictError('No recorded time was found. Choose a duration or Not sure.');
    if (ownTimer)
      await stopTimer(
        tx,
        userId,
        { sessionId: ownTimer.id, requestedAt: input.requestedAt },
        receivedAt,
      );
    if (input.timeChoice === 'manual')
      await createTimeEntry(
        tx,
        userId,
        {
          taskId,
          durationMinutes: input.minutes!,
          workDate: input.workDate!,
          description: '',
          allowOverlap: false,
        },
        (await getUserSettings(tx, userId)).timezone,
      );
    const [done] = await tx
      .select()
      .from(taskStatuses)
      .where(
        and(
          eq(taskStatuses.workspaceId, task.workspaceId),
          eq(taskStatuses.countsAsCompleted, true),
        ),
      );
    if (!done) throw new ConflictError('This area needs a completed status.');
    const saved = await changeTaskStatus(tx, userId, taskId, { statusId: done.id });
    await tx
      .insert(taskCompletions)
      .values({
        userId,
        taskId,
        requestId: input.requestId,
        fingerprint,
        timeChoice: input.timeChoice,
        estimateAtCompletion: task.estimatedMinutes,
        recordedSeconds: await recordedSeconds(tx, userId, taskId),
        completedAt: new Date(saved.completedAt!),
      });
    return saved;
  });
}
