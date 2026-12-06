'use client';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { useProjects } from '@/lib/api/queries';
import { ErrorText, Sheet, Loading } from './shared';
import s from './tracker.module.css';

export function ProjectManager({ area, close }: { area: string; close: () => void }) {
  const client = useQueryClient();
  const projects = useProjects({ workspaceId: area, includeArchived: true });
  const [name, setName] = useState('');
  const [edit, setEdit] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () =>
      edit
        ? api.patch(`/projects/${edit}`, { name })
        : api.post('/projects', { workspaceId: area, name }),
    onSuccess: () => {
      setEdit(null);
      setName('');
      void client.invalidateQueries({ queryKey: ['projects'] });
      void client.invalidateQueries({ queryKey: ['tracker'] });
    },
  });
  const archive = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      api.post(`/projects/${id}/${archived ? 'archive' : 'restore'}`),
    onSuccess: () => {
      setConfirm(null);
      void client.invalidateQueries({ queryKey: ['projects'] });
    },
  });
  return (
    <Sheet title="Projects" close={close} busy={save.isPending || archive.isPending}>
      <div className={s.stack}>
        <p className={s.subtle}>
          Optional groups for related work. Archiving keeps tasks and history.
        </p>
        <form
          className={s.capture}
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <input
            required
            maxLength={120}
            aria-label="Project name"
            placeholder="Project name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className={`${s.button} ${s.primary}`} disabled={save.isPending}>
            {save.isPending ? 'Saving…' : edit ? 'Save' : 'Add'}
          </button>
          {edit && (
            <button
              className={s.button}
              type="button"
              onClick={() => {
                setEdit(null);
                setName('');
              }}
            >
              Cancel
            </button>
          )}
        </form>
        <ErrorText error={save.error ?? archive.error ?? projects.error} />
        {projects.isLoading && <Loading />}
        {projects.data?.map((p) => (
          <div key={p.id} className={s.stack}>
            <div className={s.heading}>
              <span>
                {p.name}
                {p.archivedAt ? ' · Archived' : ''}
              </span>
              <div className={s.actions}>
                <button
                  className={s.button}
                  onClick={() => {
                    setEdit(p.id);
                    setName(p.name);
                  }}
                >
                  Edit
                </button>
                <button
                  className={s.button}
                  disabled={archive.isPending}
                  onClick={() =>
                    p.archivedAt ? archive.mutate({ id: p.id, archived: false }) : setConfirm(p.id)
                  }
                >
                  {p.archivedAt ? 'Restore' : 'Archive'}
                </button>
              </div>
            </div>
            {confirm === p.id && (
              <div className={s.stack}>
                <p className={s.subtle}>
                  Archive {p.name}? Its tasks and recorded time will remain.
                </p>
                <div className={s.actions}>
                  <button
                    className={s.button}
                    disabled={archive.isPending}
                    onClick={() => archive.mutate({ id: p.id, archived: true })}
                  >
                    Confirm archive
                  </button>
                  <button className={s.button} onClick={() => setConfirm(null)}>
                    Keep project
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </Sheet>
  );
}
