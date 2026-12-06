'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Sun,
  History as HistoryIcon,
  ChartNoAxesCombined,
  Settings2,
  Play,
  Pause,
  Square,
} from 'lucide-react';
import { useApp } from '../app/context';
import { useTimerActions } from '../app/timer-actions';
import { useTimerClock } from '../app/timer-clock';
import { CompletionProvider, useCompletion } from './completion';
import s from './tracker.module.css';
const TaskDetails = dynamic(() => import('./details').then((m) => m.TaskDetails));
const CaptureSheet = dynamic(() => import('./capture').then((m) => m.CaptureSheet));
const ProjectManager = dynamic(() => import('./projects').then((m) => m.ProjectManager));
const sections = [
  ['Today', '/dashboard/today', Sun],
  ['History', '/dashboard/history', HistoryIcon],
  ['Insights', '/dashboard/insights', ChartNoAxesCombined],
] as const;

export function TrackerShell({
  children,
}: {
  children: ReactNode;
  user?: { name: string; email: string };
}) {
  const app = useApp();
  const path = usePathname();
  const params = useSearchParams();
  const task = params.get('task') ?? params.get('taskId');
  const [closedPanel, setClosedPanel] = useState<string | null>(null);
  const panelKey = path + params.toString();
  const projects = params.get('panel') === 'projects' && closedPanel !== panelKey;
  const openTask = app.openTask;
  useEffect(() => {
    if (task) openTask(task);
  }, [task, openTask]);
  return (
    <div className={s.root}>
      <CompletionProvider>
        <header className={s.header}>
          <Link href="/dashboard/today" className={s.brand}>
            daymark<span style={{ color: 'var(--accent)' }}>.</span>
          </Link>
          <nav className={s.nav} aria-label="Main navigation">
            {sections.map(([name, href, Icon]) => (
              <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
                <Icon size={18} />
                {name}
              </Link>
            ))}
          </nav>
          <Link href="/dashboard/settings" className={s.icon} aria-label="Settings">
            <Settings2 size={20} />
          </Link>
        </header>
        <main className={s.main}>{children}</main>
        <CompactTimer />
        {app.toastMessage && (
          <div className={s.toast} role="status">
            {app.toastMessage}
          </div>
        )}
        {app.selectedTaskId && (
          <TaskDetails id={app.selectedTaskId} close={() => app.openTask(null)} />
        )}
        {app.createDefaults && <CaptureSheet close={app.closeCreate} />}
        {projects && app.activeWorkspaces[0] && (
          <ProjectManager
            area={app.workspaceId ?? app.activeWorkspaces[0].id}
            close={() => setClosedPanel(panelKey)}
          />
        )}
      </CompletionProvider>
    </div>
  );
}
function CompactTimer() {
  const completion = useCompletion();
  const timer = useTimerActions();
  const app = useApp();
  const seconds = useTimerClock(timer.state);
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const change = () => setKeyboard(window.innerHeight - viewport.height > 150);
    viewport.addEventListener('resize', change);
    return () => viewport.removeEventListener('resize', change);
  }, []);
  const active = timer.state?.active;
  const completing = !!active && completion.pending === active.task.id;
  if (!active || keyboard) return null;
  const clock = `${Math.floor(seconds / 3600)
    .toString()
    .padStart(2, '0')}:${Math.floor((seconds % 3600) / 60)
    .toString()
    .padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  return (
    <aside className={s.timer} aria-label="Current timer">
      <button className={s.timerLabel} onClick={() => app.openTask(active.task.id)}>
        <strong>{active.task.title}</strong>
        <small>
          {completing
            ? 'Finishing…'
            : timer.saving
              ? 'Saving…'
              : timer.needsRetry
                ? 'Save failed. Retry Stop.'
                : `${clock} · ${active.status}`}
        </small>
      </button>
      <button
        className={s.icon}
        disabled={timer.busy || timer.needsRetry || completing}
        aria-label={active.status === 'running' ? 'Pause timer' : 'Resume timer'}
        onClick={timer.toggle}
      >
        {active.status === 'running' ? <Pause size={19} /> : <Play size={19} />}
      </button>
      <button className={s.button} disabled={timer.busy || completing} onClick={() => timer.stop()}>
        <Square size={15} />
        {timer.needsRetry ? 'Retry' : 'Stop'}
      </button>
    </aside>
  );
}
