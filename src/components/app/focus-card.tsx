'use client';
import { Timer as TimerIcon, Pause, Play, Square, Leaf } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { TaskSummary } from '@/lib/api/types';
import { formatDuration } from '@/lib/dates';
import { useApp } from './context';
import { useTimerActions } from './timer-actions';
import { useTimerClock } from './timer-clock';
export function FocusCard({ suggestion }: { suggestion?: TaskSummary }) {
  const app = useApp();
  const timer = useTimerActions();
  const seconds = useTimerClock(timer.state);
  const active = timer.state?.active;
  const title = active?.task.title ?? suggestion?.title;
  const meta = active
    ? `${app.workspaceLabel(active.task.workspaceId)} / ${active.task.projectName ?? 'No project'}${active.phaseName ? ` · ${active.phaseName}` : ''}`
    : suggestion
      ? `${app.workspaceLabel(suggestion.workspaceId)} / ${suggestion.projectName ?? 'No project'}`
      : 'Add a task to begin your focus session';
  return (
    <section className="card focus-card">
      <div className="focus-top">
        <span>
          <span className={`live-dot ${active?.status === 'running' ? 'live' : ''}`} />
          {timer.saving
            ? 'SAVING SESSION'
            : timer.needsRetry
              ? 'NOT SAVED · RETRY STOP'
              : active
                ? active.status === 'running'
                  ? 'FOCUS SESSION'
                  : 'SESSION PAUSED'
                : 'A LITTLE SPACE TO FOCUS'}
        </span>
        <TimerIcon size={17} />
      </div>
      <div className="focus-time" aria-live="off">
        {formatDuration(seconds)}
      </div>
      <p className="focus-title">
        {title ? (
          <button
            className="text-link"
            onClick={() => app.openTask((active?.task.id ?? suggestion?.id)!)}
          >
            {title}
          </button>
        ) : (
          'Your next great thing'
        )}
      </p>
      <p className="focus-meta">{meta}</p>
      <div className="focus-controls">
        {active ? (
          <>
            <Button
              className="focus-button"
              onClick={timer.toggle}
              disabled={timer.busy || timer.needsRetry}
            >
              {active.status === 'running' ? (
                <Pause size={15} fill="currentColor" />
              ) : (
                <Play size={15} fill="currentColor" />
              )}
              {active.status === 'running' ? 'Pause session' : 'Resume session'}
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => timer.stop()}
              disabled={timer.busy}
              aria-label="Stop and save session"
            >
              <Square size={13} fill="currentColor" />
            </Button>
          </>
        ) : (
          <Button
            className="focus-button"
            disabled={!suggestion || timer.busy}
            onClick={() => suggestion && timer.start(suggestion.id)}
          >
            <Play size={15} fill="currentColor" />
            Start focus session
          </Button>
        )}
      </div>
      <div className="focus-foot">
        <Leaf size={13} />
        <span>
          One thing at a time. Time is measured on the server, so it survives refreshes and devices.
        </span>
      </div>
    </section>
  );
}
