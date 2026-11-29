/**
 * Authenticated application routes. Everything lives under /dashboard so the
 * public website owns the root and crawlers can be told to stay out.
 */
export const appSections = [
  {
    name: 'Today',
    path: '/dashboard/today',
    icon: 'LayoutDashboard',
    headline: 'What are you working on?',
  },
  {
    name: 'My day',
    path: '/dashboard/my-day',
    icon: 'Sun',
    headline: 'Make space for what matters.',
  },
  {
    name: 'Planner',
    path: '/dashboard/planner',
    icon: 'CalendarDays',
    headline: 'A good week starts with a plan.',
  },
  {
    name: 'Tasks',
    path: '/dashboard/tasks',
    icon: 'ListTodo',
    headline: 'Big ideas. Small next steps.',
  },
  {
    name: 'Projects',
    path: '/dashboard/projects',
    icon: 'FolderKanban',
    headline: 'Give your ideas a place to grow.',
  },
  {
    name: 'Development',
    path: '/dashboard/development',
    icon: 'Code2',
    headline: 'From first commit to delivered.',
  },
  {
    name: 'Time tracking',
    path: '/dashboard/time-tracking',
    icon: 'Clock3',
    headline: 'Every focused moment counts.',
  },
  {
    name: 'Activity',
    path: '/dashboard/activity',
    icon: 'Activity',
    headline: 'A record of moving forward.',
  },
  {
    name: 'Journal',
    path: '/dashboard/journal',
    icon: 'BookOpen',
    headline: 'A moment to reflect.',
  },
  {
    name: 'Analytics',
    path: '/dashboard/analytics',
    icon: 'ChartNoAxesCombined',
    headline: 'Understand your own rhythm.',
  },
  {
    name: 'Reports',
    path: '/dashboard/insights',
    icon: 'ChartNoAxesCombined',
    headline: 'A look at your progress.',
  },
] as const;

export type AppSectionName = (typeof appSections)[number]['name'];

/** The everyday workflow. Existing URLs and advanced records remain available. */
export const primaryAppSections = appSections.filter((section) =>
  [
    '/dashboard/today',
    '/dashboard/tasks',
    '/dashboard/projects',
    '/dashboard/time-tracking',
  ].includes(section.path),
);
export const moreAppSections = appSections.filter(
  (section) => !primaryAppSections.includes(section),
);

export const settingsSections = [
  { name: 'Settings', path: '/dashboard/settings', headline: 'Make this space your own.' },
  {
    name: 'Workspaces',
    path: '/dashboard/settings/workspaces',
    headline: 'Shape the spaces you work in.',
  },
  { name: 'Account', path: '/dashboard/settings/account', headline: 'Your account, your rules.' },
] as const;

export function sectionForPath(pathname: string) {
  const all = [...appSections, ...settingsSections];
  const exact = all.find((section) => section.path === pathname);
  if (exact) return exact;
  return [...all]
    .sort((a, b) => b.path.length - a.path.length)
    .find((section) => pathname.startsWith(section.path + '/'));
}
