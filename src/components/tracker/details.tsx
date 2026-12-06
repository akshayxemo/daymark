'use client';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { useTask, useProjects } from '@/lib/api/queries';
import type { TaskDetail } from '@/lib/api/types';
import { useApp } from '../app/context';
import { TaskRow } from './tasks';
import { ProjectManager } from './projects';
import { Sheet, ErrorText, Loading, duration } from './shared';
import s from './tracker.module.css';

const LegacyDevelopment = dynamic(() =>
  import('../app/task-drawer-dev').then((m) => m.TaskDrawerDevelopment),
);
const LegacyHistory = dynamic(() =>
  import('../app/task-drawer-history').then((m) => m.TaskDrawerHistory),
);
export function TaskDetails({ id, close }: { id: string; close: () => void }) {
  const query = useTask(id);
  return (
    <Sheet title="Your work" close={close}>
      {query.isLoading && <Loading />}
      <ErrorText error={query.error} />
      {query.data && <DetailBody key={query.data.id} task={query.data} />}
    </Sheet>
  );
}
function DetailBody({ task }: { task: TaskDetail }) {
  const client = useQueryClient();
  const app = useApp();
  const projects = useProjects({ workspaceId: task.workspaceId, includeArchived: true });
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.description);
  const [estimate, setEstimate] = useState(task.estimatedMinutes?.toString() ?? '');
  const [project, setProject] = useState(task.projectId ?? '');
  const [due, setDue] = useState(task.dueDate ?? '');
  const [advanced, setAdvanced] = useState(false);
  const [history, setHistory] = useState(false);
  const [manage, setManage] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const refresh = () => {
    for (const key of ['tracker', 'tasks', 'task'])
      void client.invalidateQueries({ queryKey: [key] });
  };
  const save = useMutation({
    mutationFn: () =>
      api.patch(`/tasks/${task.id}`, {
        title,
        description: notes,
        estimatedMinutes: estimate ? Number(estimate) : null,
        projectId: project || null,
        dueDate: due || null,
      }),
    onSuccess: () => {
      refresh();
      app.toast('Saved');
    },
  });
  const archive = useMutation({
    mutationFn: () => api.post(`/tasks/${task.id}/${task.archivedAt ? 'restore' : 'archive'}`),
    onSuccess: () => {
      refresh();
      app.toast(task.archivedAt ? 'Restored' : 'Archived. Your history was kept.');
      setConfirm(false);
    },
  });
  return (
    <div className={s.stack}>
      <TaskRow task={task} />
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <label className={s.field}>
          Title
          <input
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={!!task.archivedAt}
          />
        </label>
        <label className={s.field}>
          Notes
          <textarea
            value={notes}
            maxLength={20000}
            onChange={(e) => setNotes(e.target.value)}
            disabled={!!task.archivedAt}
          />
        </label>
        <details className={s.disclosure}>
          <summary>Project, estimate, and deadline</summary>
          <div className={s.stack}>
            <label className={s.field}>
              Project
              <select
                disabled={!!task.archivedAt}
                value={project}
                onChange={(e) =>
                  e.target.value === 'manage' ? setManage(true) : setProject(e.target.value)
                }
              >
                <option value="">No project</option>
                {projects.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.archivedAt ? ' (archived)' : ''}
                  </option>
                ))}
                <option value="manage">Manage projects…</option>
              </select>
            </label>
            <div className={s.grid}>
              <label className={s.field}>
                Estimate (minutes)
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="100000"
                  value={estimate}
                  onChange={(e) => setEstimate(e.target.value)}
                />
              </label>
              <label className={s.field}>
                Deadline
                <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
              </label>
            </div>
          </div>
        </details>
        <ErrorText error={save.error} />
        <button className={s.button} disabled={save.isPending || !!task.archivedAt}>
          {save.isPending ? 'Saving…' : 'Save details'}
        </button>
      </form>
      <TimeEditor task={task} refresh={refresh} />
      {task.subtasks.length > 0 && (
        <section>
          <h3 className={s.sectionTitle}>Related steps</h3>
          {task.subtasks.map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
        </section>
      )}
      <details className={s.disclosure} onToggle={(e) => setHistory(e.currentTarget.open)}>
        <summary>Change history</summary>
        {history && <LegacyHistory task={task} />}
      </details>
      <details className={s.disclosure} onToggle={(e) => setAdvanced(e.currentTarget.open)}>
        <summary>Development and delivery records</summary>
        {advanced && <LegacyDevelopment task={task} />}
      </details>
      <ErrorText error={archive.error} />
      {confirm ? (
        <div className={s.stack}>
          <p className={s.subtle}>
            Archive this task? All recorded time and history stay available.
          </p>
          <div className={s.actions}>
            <button
              className={s.button}
              disabled={archive.isPending}
              onClick={() => archive.mutate()}
            >
              Confirm archive
            </button>
            <button className={s.button} onClick={() => setConfirm(false)}>
              Keep task
            </button>
          </div>
        </div>
      ) : (
        <button
          className={s.button}
          disabled={archive.isPending}
          onClick={() => (task.archivedAt ? archive.mutate() : setConfirm(true))}
        >
          {task.archivedAt ? 'Restore task' : 'Archive task'}
        </button>
      )}
      {manage && <ProjectManager area={task.workspaceId} close={() => setManage(false)} />}
    </div>
  );
}
function TimeEditor({ task, refresh }: { task: TaskDetail; refresh: () => void }) {
  const app = useApp();
  const [edit, setEdit] = useState<string | null>(null);
  const [minutes, setMinutes] = useState('');
  const [date, setDate] = useState(app.today);
  const [remove, setRemove] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () =>
      edit
        ? api.patch(`/time/entries/${edit}`, {
            durationMinutes: Number(minutes),
            workDate: date,
            startedAt: null,
            endedAt: null,
          })
        : api.post('/time/entries', {
            taskId: task.id,
            durationMinutes: Number(minutes),
            workDate: date,
            startedAt: null,
            endedAt: null,
          }),
    onSuccess: () => {
      setMinutes('');
      setEdit(null);
      refresh();
      app.toast('Time saved');
    },
  });
  const del = useMutation({
    mutationFn: () => api.delete(`/time/entries/${remove}`),
    onSuccess: () => {
      setRemove(null);
      refresh();
    },
  });
  return (
    <section className={s.stack}>
      <div>
        <h3 className={s.sectionTitle}>Recorded time · {duration(task.trackedSeconds)}</h3>
        {task.trackedSeconds === 0 && (
          <p className={s.subtle}>Time is unrecorded. Add it whenever you know.</p>
        )}
      </div>
      {task.sessions
        .filter((t) => t.status === 'completed')
        .map((t) => (
          <div className={s.heading} key={t.id}>
            <span className={s.subtle}>Timer · {new Date(t.startedAt).toLocaleDateString()}</span>
            <span>{duration(t.durationSeconds)}</span>
          </div>
        ))}
      {task.timeEntries.map((t) => (
        <div className={s.stack} key={t.id}>
          <div className={s.heading}>
            <span className={s.subtle}>
              {t.workDate} · {duration(t.durationSeconds)}
            </span>
            <div className={s.actions}>
              <button
                className={s.button}
                disabled={!!task.archivedAt}
                onClick={() => {
                  setEdit(t.id);
                  setMinutes(String(t.durationSeconds / 60));
                  setDate(t.workDate);
                }}
              >
                Edit
              </button>
              <button
                className={s.button}
                disabled={!!task.archivedAt}
                onClick={() => setRemove(t.id)}
              >
                Remove
              </button>
            </div>
          </div>
          {remove === t.id && (
            <div className={s.actions}>
              <span className={s.subtle}>Remove this time entry?</span>
              <button className={s.button} disabled={del.isPending} onClick={() => del.mutate()}>
                Confirm
              </button>
              <button className={s.button} onClick={() => setRemove(null)}>
                Cancel
              </button>
            </div>
          )}
        </div>
      ))}
      {!task.archivedAt && (
        <form
          className={s.stack}
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className={s.grid}>
            <label className={s.field}>
              {edit ? 'Correct minutes' : 'Add minutes'}
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="1440"
                step="1"
                required
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </label>
            <label className={s.field}>
              Work date
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
          <div className={s.actions}>
            <button className={s.button} disabled={save.isPending}>
              {save.isPending ? 'Saving…' : edit ? 'Save correction' : 'Add time'}
            </button>
            {edit && (
              <button
                type="button"
                className={s.button}
                onClick={() => {
                  setEdit(null);
                  setMinutes('');
                }}
              >
                Cancel
              </button>
            )}
          </div>
          <ErrorText error={save.error ?? del.error} />
        </form>
      )}
    </section>
  );
}
