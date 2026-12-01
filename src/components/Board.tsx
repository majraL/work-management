import { useMemo, useState, type ReactNode } from 'react'
import { addDays, formatDue, isoDate } from '../lib/dates'
import { byCompletedDesc, byDueDate, byPriority } from '../lib/sort'
import type { Task, View } from '../lib/types'
import type { Workspace } from '../hooks/useWorkspace'
import { ProjectSettings } from './ProjectSettings'
import { QuickAdd } from './QuickAdd'
import { TaskSection } from './TaskSection'

interface Props {
  view: View
  ws: Workspace
  onNavigate: (view: View) => void
}

/** The main panel: header, quick add and the task lists for the current view. */
export function Board({ view, ws, onNavigate }: Props) {
  const [editingProject, setEditingProject] = useState(false)
  const today = isoDate()
  const project = view.kind === 'project' ? ws.projects.find((p) => p.id === view.id) : undefined

  const common = {
    projects: ws.projects,
    onUpdate: ws.updateTask,
    onDelete: ws.deleteTask,
  }

  const open = useMemo(() => ws.tasks.filter((t) => !t.done), [ws.tasks])
  const done = useMemo(() => ws.tasks.filter((t) => t.done).sort(byCompletedDesc), [ws.tasks])

  let title = ''
  let subtitle = ''
  let defaults: { project_id: string | null; due_date: string | null } = { project_id: null, due_date: null }
  let body: ReactNode = null

  if (view.kind === 'today') {
    title = 'Today'
    subtitle = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
    defaults = { project_id: null, due_date: today }
    const overdue = open.filter((t) => t.due_date && t.due_date < today).sort(byPriority)
    const dueToday = open.filter((t) => t.due_date === today).sort(byPriority)
    const highNoDate = open.filter((t) => !t.due_date && t.priority === 1).sort(byPriority)
    const doneToday = done.filter((t) => t.completed_at && isoDate(new Date(t.completed_at)) === today)
    const nothing = !overdue.length && !dueToday.length && !highNoDate.length
    body = (
      <>
        {nothing && <Empty text={doneToday.length ? 'All done for today. 🎉' : 'Nothing due today. Add something above, or plan from a project.'} />}
        <TaskSection title="Overdue" tone="danger" tasks={overdue} showProject {...common} />
        <TaskSection title={overdue.length || highNoDate.length ? 'Due today' : undefined} tasks={dueToday} showProject {...common} />
        <TaskSection title="High priority · no date" tasks={highNoDate} showProject {...common} />
        <TaskSection title="Completed today" tasks={doneToday} showProject collapsible {...common} />
      </>
    )
  } else if (view.kind === 'upcoming') {
    title = 'Upcoming'
    subtitle = 'Everything with a date after today'
    defaults = { project_id: null, due_date: addDays(1) }
    const future = open.filter((t) => t.due_date && t.due_date > today).sort(byDueDate)
    const groups = new Map<string, Task[]>()
    for (const t of future) groups.set(t.due_date!, [...(groups.get(t.due_date!) ?? []), t])
    body = future.length
      ? [...groups.entries()].map(([date, items]) => (
          <TaskSection key={date} title={formatDue(date).label} tasks={items} showProject {...common} />
        ))
      : <Empty text="Nothing scheduled ahead." />
  } else if (view.kind === 'inbox') {
    title = 'Inbox'
    subtitle = 'Tasks not in a project yet'
    const items = open.filter((t) => !t.project_id).sort(byPriority)
    body = (
      <>
        {!items.length && <Empty text="Inbox is empty." />}
        <TaskSection tasks={items} showProject={false} {...common} />
        <TaskSection title="Completed" tasks={done.filter((t) => !t.project_id)} showProject={false} collapsible {...common} />
      </>
    )
  } else if (project) {
    title = project.name
    subtitle = project.archived ? 'Archived' : ''
    defaults = { project_id: project.id, due_date: null }
    const items = open.filter((t) => t.project_id === project.id).sort(byPriority)
    body = (
      <>
        {editingProject && (
          <ProjectSettings project={project} onUpdate={ws.updateProject} onClose={() => setEditingProject(false)}
            onDelete={(id) => { ws.deleteProject(id); setEditingProject(false); onNavigate({ kind: 'today' }) }} />
        )}
        {!items.length && <Empty text="No open tasks in this project." />}
        <TaskSection tasks={items} showProject={false} {...common} />
        <TaskSection title="Completed" tasks={done.filter((t) => t.project_id === project.id)} showProject={false} collapsible {...common} />
      </>
    )
  } else {
    body = <Empty text={ws.loading ? 'Loading…' : 'Project not found.'} />
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-6 sm:px-8 sm:py-10">
      <header className="flex items-start gap-3">
        {project && <span className="mt-2.5 size-3 rounded-full shrink-0" style={{ backgroundColor: project.color }} />}
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-semibold text-ink truncate">{title}</h1>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
        {project && (
          <button type="button" className="btn-ghost" onClick={() => setEditingProject(!editingProject)}>Edit</button>
        )}
      </header>

      {(view.kind !== 'project' || project) && (
        <QuickAdd projects={ws.projects} defaults={defaults} onAdd={ws.addTask} />
      )}

      {ws.loading ? <Empty text="Loading…" /> : <div className="space-y-6">{body}</div>}
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{text}</p>
}
