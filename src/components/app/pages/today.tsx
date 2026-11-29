'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api/client';
import { keys, useApiMutation, useProjects, useTasks } from '@/lib/api/queries';
import type { TaskSummary } from '@/lib/api/types';
import { useApp } from '../context';
import { FocusCard } from '../focus-card';
import { ErrorNote, LoadingRows, SectionHead } from '../shared';
import { PersonalTaskList } from '../task-list';

/** The default screen intentionally needs no analytics or reporting queries. */
export function TodayPage() {
  const app = useApp();
  const client = useQueryClient();
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const projects = useProjects({ workspaceId: app.workspaceId });
  const taskQuery = {
    workspaceId: app.workspaceId,
    completed: false,
    limit: 50,
    sort: 'updated',
    order: 'desc',
  };
  const tasks = useTasks(taskQuery);
  const selectedProject = projects.data?.find((project) => project.id === projectId);
  const create = useApiMutation(
    (name: string) =>
      api.post<TaskSummary>('/tasks', {
        title: name,
        workspaceId: selectedProject?.workspaceId ?? app.workspaceId ?? app.activeWorkspaces[0]?.id,
        projectId: selectedProject?.id ?? null,
        plannedDate: app.today,
        priority: 'medium',
      }),
    'tasks',
    {
      onSuccess: (task) => {
        client.setQueryData<{ items: TaskSummary[]; total: number }>(
          keys.tasks(taskQuery),
          (old) =>
            old
              ? {
                  items: [task, ...old.items.filter((item) => item.id !== task.id)].slice(0, 50),
                  total: old.total + 1,
                }
              : { items: [task], total: 1 },
        );
        setTitle('');
        app.toast('Task added');
      },
    },
  );
  function capture(event: FormEvent) {
    event.preventDefault();
    if (title.trim()) create.mutate(title.trim());
  }
  const list = tasks.data?.items ?? [];
  return (
    <div className="personal-today">
      <section className="card capture-card">
        <SectionHead
          title="One small next step"
          subtitle="Add something to work on. A project is optional."
        />
        <form className="quick-capture" onSubmit={capture}>
          <input
            aria-label="Quick task"
            placeholder="What do you want to get done?"
            maxLength={200}
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <select
            aria-label="Quick task project"
            value={selectedProject?.id ?? ''}
            onChange={(event) => setProjectId(event.target.value)}
          >
            <option value="">No project</option>
            {(projects.data ?? [])
              .filter((p) => !p.archivedAt)
              .map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
          </select>
          <Button type="submit" disabled={create.isPending || !app.activeWorkspaces.length}>
            <Plus size={16} />
            {create.isPending ? 'Adding…' : 'Add'}
          </Button>
        </form>
        <ErrorNote error={create.error ?? projects.error} />
      </section>
      <div className="personal-work-grid">
        <section className="card personal-task-list">
          <SectionHead
            title="Your next steps"
            subtitle="Complete a task or press Play to focus on it."
            action={
              <Link className="text-link" href="/dashboard/tasks">
                All tasks
              </Link>
            }
          />
          {tasks.isLoading && <LoadingRows rows={3} />}
          <ErrorNote error={tasks.error} />
          {!tasks.isLoading && !tasks.error && (
            <PersonalTaskList tasks={list} empty="Nothing waiting. Add your next task above." />
          )}
          {(tasks.data?.total ?? 0) > 50 && (
            <Link className="text-link personal-list-footer" href="/dashboard/tasks">
              See all {tasks.data?.total} tasks
            </Link>
          )}
        </section>
        <FocusCard suggestion={list[0]} />
      </div>
      <p className="personal-help">
        Add a task, press Play, then stop when you’re done. Your history is saved in Time.
      </p>
    </div>
  );
}
