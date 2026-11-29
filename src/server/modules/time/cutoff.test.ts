import { describe, expect, it } from 'vitest';
import { stopCutoff } from './cutoff';

describe('timer stop cutoff', () => {
  const received = new Date('2026-11-30T10:00:10Z');
  it('uses the click time for a short network delay', () => {
    expect(stopCutoff(received, '2026-11-30T10:00:07Z').toISOString()).toBe(
      '2026-11-30T10:00:07.000Z',
    );
  });
  it('does not add time spent on authentication, locks or database queries', () => {
    const cutoff = stopCutoff(received);
    const processingFinished = new Date(received.getTime() + 8000);
    expect(cutoff.getTime()).toBe(received.getTime());
    expect(cutoff.getTime()).toBeLessThan(processingFinished.getTime());
  });
  it('does not trust future, invalid or excessively old device timestamps', () => {
    for (const value of ['2026-11-30T10:00:11Z', '2026-11-30T08:00:00Z', 'invalid']) {
      expect(stopCutoff(received, value)).toBe(received);
    }
  });
});
