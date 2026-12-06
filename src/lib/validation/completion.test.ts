import { describe, expect, it } from 'vitest';
import { completeTaskSchema } from './completion';
const requestId = '00000000-0000-4000-8000-000000000001';
describe('completion request', () => {
  it('accepts only explicitly chosen manual time and a valid work date', () => {
    expect(
      completeTaskSchema.safeParse({
        requestId,
        timeChoice: 'manual',
        minutes: 30,
        workDate: '2026-12-06',
      }).success,
    ).toBe(true);
    for (const minutes of [0, -1, 1441, 1.5])
      expect(
        completeTaskSchema.safeParse({
          requestId,
          timeChoice: 'manual',
          minutes,
          workDate: '2026-12-06',
        }).success,
      ).toBe(false);
    expect(
      completeTaskSchema.safeParse({ requestId, timeChoice: 'manual', minutes: 45 }).success,
    ).toBe(false);
    expect(
      completeTaskSchema.safeParse({
        requestId,
        timeChoice: 'unrecorded',
        minutes: 45,
        workDate: '2026-12-06',
      }).success,
    ).toBe(false);
    expect(completeTaskSchema.safeParse({ requestId, timeChoice: 'unrecorded' }).success).toBe(
      true,
    );
  });
});
