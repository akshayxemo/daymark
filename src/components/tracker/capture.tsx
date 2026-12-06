'use client';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { useProjects } from '@/lib/api/queries';
import { useApp } from '../app/context';
import { ErrorText, Sheet } from './shared';
import { ProjectManager } from './projects';
import s from './tracker.module.css';

export function CaptureSheet({
  title: initial = '',
  close,
}: {
  title?: string;
  close: () => void;
}) {
  const app = useApp();
  const client = useQueryClient();
  const [title, setTitle] = useState(initial);
  const [area, setArea] = useState(
    app.createDefaults?.workspaceId ??
      app.workspaceId ??
      app.settings.defaultWorkspaceId ??
      app.activeWorkspaces.find((w) => w.kind === 'personal')?.id ??
      app.activeWorkspaces[0]?.id ??
      '',
  );
  const [project, setProject] = useState(app.createDefaults?.projectId ?? '');
  const [estimate, setEstimate] = useState('');
  const [date, setDate] = useState(app.createDefaults?.plannedDate ?? app.today);
  const [due, setDue] = useState('');
  const [manage, setManage] = useState(false);
  const projects = useProjects({ workspaceId: area });
  const save = useMutation({
    mutationFn: () =>
      api.post('/tasks', {
        title: title.trim(),
        workspaceId: area,
        projectId: project || null,
        estimatedMinutes: estimate ? Number(estimate) : null,
        plannedDate: date || null,
        dueDate: due || null,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['tracker'] });
      void client.invalidateQueries({ queryKey: ['tasks'] });
      close();
    },
  });
  return (
    <Sheet title="Add something" close={close} busy={save.isPending}>
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <label className={s.field}>
          What will you work on?
          <input
            autoFocus
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <details className={s.disclosure}>
          <summary>Optional details</summary>
          <div className={s.stack}>
            <label className={s.field}>
              Area
              <select
                value={area}
                onChange={(e) => {
                  setArea(e.target.value);
                  setProject('');
                }}
              >
                {app.activeWorkspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={s.field}>
              Project
              <select
                value={project}
                onChange={(e) =>
                  e.target.value === 'manage' ? setManage(true) : setProject(e.target.value)
                }
              >
                <option value="">No project</option>
                {projects.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                <option value="manage">Manage projects…</option>
              </select>
            </label>
            <label className={s.field}>
              Estimate (minutes)
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="100000"
                value={estimate}
                onChange={(e) => setEstimate(e.target.value)}
                placeholder="Optional"
              />
            </label>
            <div className={s.grid}>
              <label className={s.field}>
                Work date
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
              <label className={s.field}>
                Deadline
                <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
              </label>
            </div>
          </div>
        </details>
        <ErrorText error={save.error} />
        <button className={`${s.button} ${s.primary}`} disabled={save.isPending}>
          {save.isPending ? 'Adding…' : 'Add task'}
        </button>
      </form>
      {manage && (
        <ProjectManager
          area={area}
          close={() => {
            setManage(false);
            void projects.refetch();
          }}
        />
      )}
    </Sheet>
  );
}
