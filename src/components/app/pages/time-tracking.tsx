'use client';
import { Clock3, Download } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useTimeRecords } from '@/lib/api/queries';
import { formatIsoDate, hoursLabel, rangeForPeriod } from '@/lib/dates';
import { useApp } from '../context';
import { FocusCard } from '../focus-card';
import { ErrorNote, LoadingRows, SectionHead, WorkspaceTag } from '../shared';

const PAGE = 50;

export function TimeTrackingPage() {
  const app = useApp();
  const range = rangeForPeriod(app.period, app.today, app.settings.weekStartsOn);
  const scope = JSON.stringify([app.workspaceId, range.from, range.to]);
  const [page, setPage] = useState({ scope, offset: 0 });
  const offset = page.scope === scope ? page.offset : 0;
  const setOffset = (value: number) => setPage({ scope, offset: value });
  const records = useTimeRecords({ ...range, workspaceId: app.workspaceId, limit: PAGE, offset });
  return (
    <div className="personal-work-grid">
      <section className="card">
        <SectionHead
          title="Session history"
          subtitle="Your saved focus sessions. Add manual time from any task."
          action={
            <Button asChild variant="outline" size="sm">
              <a href={`/api/v1/export/csv?type=time&from=${range.from}&to=${range.to}`}>
                <Download size={13} />
                CSV
              </a>
            </Button>
          }
        />
        {records.isLoading && <LoadingRows />}
        <ErrorNote error={records.error} />
        {(records.data ?? []).map((record) => (
          <div className="session-row" key={`${record.kind}-${record.id}`}>
            <Clock3 size={16} />
            <span className="session-label">
              <button className="text-link" onClick={() => app.openTask(record.taskId)}>
                {record.taskTitle}
              </button>
              <small>
                {record.kind === 'manual' ? 'Manual entry' : 'Timer'}
                {record.phaseName ? ` · ${record.phaseName}` : ''}
                {record.description ? ` · ${record.description}` : ''}
              </small>
            </span>
            <WorkspaceTag workspaceId={record.workspaceId} />
            <time>{formatIsoDate(record.workDate)}</time>
            <strong>{hoursLabel(record.durationSeconds)}</strong>
          </div>
        ))}
        {!records.isLoading && !records.error && !records.data?.length && (
          <p className="empty">No time recorded in this period.</p>
        )}
        {((records.data?.length ?? 0) === PAGE || offset > 0) && (
          <div className="pager">
            <Button
              variant="outline"
              size="sm"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - PAGE))}
            >
              Newer
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={(records.data?.length ?? 0) < PAGE}
              onClick={() => setOffset(offset + PAGE)}
            >
              Older
            </Button>
          </div>
        )}
      </section>
      <FocusCard />
    </div>
  );
}
