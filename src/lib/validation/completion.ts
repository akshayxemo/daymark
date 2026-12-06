import { z } from 'zod';
import { isoDateSchema, uuidSchema } from './common';

export const completeTaskSchema = z
  .object({
    requestId: uuidSchema,
    timeChoice: z.enum(['existing', 'manual', 'unrecorded']),
    minutes: z.number().int().min(1).max(1440).optional(),
    workDate: isoDateSchema.optional(),
    requestedAt: z.string().datetime().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.timeChoice === 'manual' && (!value.minutes || !value.workDate)) {
      ctx.addIssue({
        code: 'custom',
        path: ['minutes'],
        message: 'Enter minutes and a work date.',
      });
    }
    if (
      value.timeChoice !== 'manual' &&
      (value.minutes !== undefined || value.workDate !== undefined)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['timeChoice'],
        message: 'Only manual time accepts minutes and a work date.',
      });
    }
  });
export type CompleteTaskInput = z.infer<typeof completeTaskSchema>;
