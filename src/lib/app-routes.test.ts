import { describe, expect, it } from 'vitest';
import { appSections, primaryAppSections, moreAppSections, sectionForPath } from './app-routes';
describe('personal tracker navigation', () => {
  it('has just four primary destinations and preserves every existing route', () => {
    expect(primaryAppSections.map((item) => item.path)).toEqual([
      '/dashboard/today',
      '/dashboard/tasks',
      '/dashboard/projects',
      '/dashboard/time-tracking',
    ]);
    expect(new Set([...primaryAppSections, ...moreAppSections].map((item) => item.path)).size).toBe(
      appSections.length,
    );
    for (const item of appSections) expect(sectionForPath(item.path)).toEqual(item);
  });
});
