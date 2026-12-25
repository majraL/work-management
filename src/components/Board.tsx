import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { addDays, formatDue, isoDate } from '../lib/dates'
import { activeTasks, byCompletedDesc, byDueDate, byPosition, byPriority } from '../lib/sort'
import { PRIORITIES, type Task, type View } from '../lib/types'
import type { Workspace } from '../hooks/useWorkspace'
import { ItemSettings } from './ItemSettings'
import { ProjectTag } from './ProjectTag'
import { QuickAdd } from './QuickAdd'
import { OrderButton, SortableTaskList } from './SortableTaskList'
import { TaskSection } from './TaskSection'

interface Props {
  view: View
  ws: Workspace
  onNavigate: (view: View) => void
}

/** The main panel: header, quick add and the task lists for the current view. */
export function Board({ view, ws, onNavigate }: Props) {
  const [editing, setEditing] = useState(false)
  const today = isoDate()
  const project = view.kind === 'project' ? ws.projects.find((p) => p.id === view.id) : undefined
  const company = view.kind === 'company'
    ? ws.companies.find((c) => c.id === view.id)
    : project ? ws.companies.find((c) => c.id === project.company_id) : undefined

  const common = {
    projects: ws.projects,
    companies: ws.companies,
    onUpdate: ws.updateTask,
    onDelete: ws.deleteTask,
  }

  const open = useMemo(() => ws.tasks.filter((t) => !t.done), [ws.tasks])
  const done = useMemo(() => ws.tasks.filter((t) => t.done).sort(byCompletedDesc), [ws.tasks])

  let title: ReactNode = ''
  let subtitle: ReactNode = ''
  let dot: string | undefined
  let defaults: { project_id: string | null; due_date: string | null } = { project_id: null, due_date: null }
  let body: ReactNode = null
  let found = true
  let headerExtra: ReactNode = null

  if (view.kind === 'tasks') {
    const items = activeTasks(ws.tasks, ws.projects, ws.companies).sort(byPriority)
    title = 'Tasks'
    subtitle = `${items.length} open ${items.length === 1 ? 'task' : 'tasks'}, highest priority first`
    body = (
      <>
        {!items.length && <Empty text="No open tasks." />}
        {PRIORITIES.map((p) => (
          <TaskSection key={p.value} title={p.value === 4 ? 'No priority' : p.label}
            tasks={items.filter((t) => t.priority === p.value)} showProject {...common} />
        ))}
      </>
    )
  } else if (view.kind === 'today') {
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
    const items = open.filter((t) => !t.project_id).sort(byPosition)
    headerExtra = <OrderButton tasks={items} onReorder={ws.reorderTasks} />
    body = (
      <>
        {!items.length && <Empty text="Inbox is empty." />}
        <SortableTaskList tasks={items} onReorder={ws.reorderTasks} className="space-y-2" showProject={false} {...common} />
        <TaskSection title="History" tasks={done.filter((t) => !t.project_id)} showProject={false} collapsible {...common} />
      </>
    )
  } else if (view.kind === 'company' && company) {
    title = company.name
    subtitle = company.archived ? 'Archived' : ''
    dot = company.color
    const projects = ws.projects
      .filter((p) => p.company_id === company.id && !p.archived)
      .sort((a, b) => a.position - b.position)
    defaults = { project_id: projects[0]?.id ?? null, due_date: null }
    body = (
      <>
        {editing && (
          <ItemSettings item={company} noun="company" onUpdate={ws.updateCompany} onClose={() => setEditing(false)}
            deleteWarning="Delete company, all its projects and their tasks?"
            onDelete={(id) => { ws.deleteCompany(id); setEditing(false); onNavigate({ kind: 'overview' }) }}>
            <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
              <input type="checkbox" checked={company.track_time} className="accent-[var(--color-accent)]"
                onChange={(e) => ws.updateCompany(company.id, { track_time: e.target.checked })} />
              Track hours — ask for a work log (day · hours · description) when a task is done
            </label>
            <label className="block text-xs text-muted">Claude Project (delegated tasks open here)
              <input type="url" defaultValue={company.claude_project_url ?? ''} key={company.claude_project_url ?? ''}
                placeholder="https://claude.ai/project/…" className="field mt-1"
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v === (company.claude_project_url ?? '')) return
                  if (v && !/^https:\/\/claude\.ai\//.test(v)) { e.target.value = company.claude_project_url ?? ''; return }
                  ws.updateCompany(company.id, { claude_project_url: v || null })
                }} />
            </label>
            <label className="block text-xs text-muted">Mail check (Claude scheduled task — the ✉ button next to the title opens it)
              <input type="url" defaultValue={company.mail_check_url ?? ''} key={company.mail_check_url ?? ''}
                placeholder="https://claude.ai/code/…" className="field mt-1"
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v === (company.mail_check_url ?? '')) return
                  if (v && !/^https:\/\/claude\.ai\//.test(v)) { e.target.value = company.mail_check_url ?? ''; return }
                  ws.updateCompany(company.id, { mail_check_url: v || null })
                }} />
            </label>
          </ItemSettings>
        )}
        {projects.map((p) => {
          const items = open.filter((t) => t.project_id === p.id).sort(byPosition)
          return (
            <section key={p.id} className="space-y-2">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => onNavigate({ kind: 'project', id: p.id })}
                  className="flex items-center gap-2 text-sm font-semibold text-ink hover:text-accent">
                  <ProjectTag project={p} />
                  <span className="text-xs font-normal text-muted">{items.length || ''}</span>
                </button>
                <OrderButton tasks={items} onReorder={ws.reorderTasks} />
              </div>
              {items.length
                ? <SortableTaskList tasks={items} onReorder={ws.reorderTasks} className="space-y-2" showProject={false} {...common} />
                : <p className="text-sm text-muted">No open tasks.</p>}
            </section>
          )
        })}
        <TaskSection title="History" collapsible showProject
          tasks={done.filter((t) => projects.some((p) => p.id === t.project_id))} {...common} />
        <AddProject onAdd={async (name) => {
          const p = await ws.addProject(name, company.color, company.id)
          if (p) onNavigate({ kind: 'project', id: p.id })
        }} />
      </>
    )
  } else if (view.kind === 'project' && project) {
    title = <ProjectTag project={project} size="lg" />
    subtitle = company
      ? <button type="button" className="hover:text-accent" onClick={() => onNavigate({ kind: 'company', id: company.id })}>{company.name}</button>
      : ''
    if (project.archived) subtitle = <>{subtitle}{company ? ' · ' : ''}Archived</>
    defaults = { project_id: project.id, due_date: null }
    const items = open.filter((t) => t.project_id === project.id).sort(byPosition)
    headerExtra = <OrderButton tasks={items} onReorder={ws.reorderTasks} />
    body = (
      <>
        {editing && (
          <ItemSettings item={project} noun="project" onUpdate={ws.updateProject} onClose={() => setEditing(false)}
            deleteWarning="Delete project and all its tasks?"
            onDelete={(id) => { ws.deleteProject(id); setEditing(false); onNavigate(company ? { kind: 'company', id: company.id } : { kind: 'overview' }) }}>
            <label className="block text-xs text-muted">Company
              <select value={project.company_id ?? ''} className="field mt-1"
                onChange={(e) => ws.updateProject(project.id, { company_id: e.target.value || null })}>
                <option value="">No company</option>
                {ws.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </ItemSettings>
        )}
        {!items.length && <Empty text="No open tasks in this project." />}
        <SortableTaskList tasks={items} onReorder={ws.reorderTasks} className="space-y-2" showProject={false} {...common} />
        <TaskSection title="History" tasks={done.filter((t) => t.project_id === project.id)} showProject={false} collapsible {...common} />
      </>
    )
  } else {
    found = false
    body = <Empty text={ws.loading ? 'Loading…' : 'Not found.'} />
  }

  const editable = view.kind === 'company' || view.kind === 'project'
  const mailUrl = view.kind === 'company' && found ? company?.mail_check_url : null

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-6 sm:px-8 sm:py-10">
      <header className="flex items-start gap-3">
        {dot && <span className="mt-2.5 size-3 rounded-full shrink-0" style={{ backgroundColor: dot }} />}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-2xl font-semibold text-ink truncate">{title}</h1>
            {mailUrl && (
              <a href={mailUrl} target="_blank" rel="noopener noreferrer"
                title={`Check mail now (opens the scheduled task — press Run now)${company?.mail_checked_at ? ` · last check ${new Date(company.mail_checked_at).toLocaleString()}` : ''}`} aria-label="Check mail now"
                className="size-9 shrink-0 rounded-lg grid place-items-center text-muted hover:bg-hover hover:text-accent">
                <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
                  <rect x="2.5" y="4.5" width="15" height="11" rx="2" />
                  <path d="m3 5.5 7 5.5 7-5.5" strokeLinecap="round" />
                </svg>
              </a>
            )}
          </div>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
        {headerExtra && <div className="self-center">{headerExtra}</div>}
        {editable && found && (
          <button type="button" className="btn-ghost" onClick={() => setEditing(!editing)}>Edit</button>
        )}
      </header>

      {found && (
        <QuickAdd projects={ws.projects} companies={ws.companies} companyId={company?.id ?? null}
          defaults={defaults} onAdd={ws.addTask} />
      )}

      {ws.loading ? <Empty text="Loading…" /> : <div className="space-y-6">{body}</div>}
    </div>
  )
}

function AddProject({ onAdd }: { onAdd: (name: string) => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    onAdd(name.trim())
    setName('')
    setOpen(false)
  }
  if (!open) {
    return <button type="button" className="btn-ghost text-muted" onClick={() => setOpen(true)}>+ Add project</button>
  }
  return (
    <form onSubmit={submit} className="flex gap-2">
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Project name" className="field flex-1" />
      <button type="submit" className="btn-primary" disabled={!name.trim()}>Add</button>
      <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
    </form>
  )
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{text}</p>
}
