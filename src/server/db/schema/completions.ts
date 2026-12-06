import {
  foreignKey,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { tasks } from './tasks';

/** Durable receipts make completion retries safe, including after a refresh. */
export const taskCompletions = pgTable(
  'task_completions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id').notNull(),
    taskId: uuid('task_id').notNull(),
    requestId: uuid('request_id').notNull(),
    fingerprint: text('fingerprint').notNull(),
    timeChoice: text('time_choice').notNull(),
    estimateAtCompletion: integer('estimate_at_completion'),
    recordedSeconds: integer('recorded_seconds').notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('task_completions_request_unique').on(t.userId, t.requestId),
    foreignKey({
      columns: [t.userId, t.taskId],
      foreignColumns: [tasks.userId, tasks.id],
    }).onDelete('cascade'),
  ],
);
