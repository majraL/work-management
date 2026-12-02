import { useState, type FormEvent, type ReactNode } from 'react'
import { projectBrand } from '../lib/color'
import { parseQuickAdd } from '../lib/quickAdd'
import { byPosition } from '../lib/sort'
import { PRIORITIES, type Company, type Priority, type Project, type View } from '../lib/types'
import type { Workspace } from '../hooks/useWorkspace'
import { MailCheckButton } from './MailCheckButton'
import { OrderButton, SortableTaskList } from './SortableTaskList'

interface Props {
  ws: Workspace
  onNavigate: (view: View) => void
}

const HIDE_EMPTY_KEY = 'wm:hideEmpty'

/** Everything on one screen: company cards → project cards → to-do rows colored by priority. */
export function Overview({ ws, onNavigate }: Props) {
  const [hideEmpty, setHideEmpty] = useState(() => {
    try { return localStorage.getItem(HIDE_EMPTY_KEY) === '1' } catch { return false }
  })
  const toggleHideEmpty = () => {
    const next = !hideEmpty
    setHideEmpty(next)
    try { localStorage.setItem(HIDE_EMPTY_KEY, next ? '1' : '0') } catch { /* ignore */ }
  }

  const open = ws.tasks.filter((t) => !t.done)
  const companies = ws.companies.filter((c) => !c.archived)
  const loose = ws.projects.filter((p) => !p.company_id && !p.archived)
  const inbox = open.filter((t) => !t.project_id).sort(byPosition)

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8 sm:py-8 space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-6">
        <div className="sm:flex-1 min-w-0">
          <h1 className="text-2xl font-semibold text-ink">Overview</h1>
          <p className="text-sm text-muted">{open.length} open tasks across {companies.length} companies</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
          {PRIORITIES.slice(0, 3).map((p) => (
            <span key={p.value} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ backgroundColor: p.color }} />{p.label}
            </span>
          ))}
          <label className="ml-2 inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input type="checkbox" checked={hideEmpty} onChange={toggleHideEmpty} className="accent-[var(--color-accent)]" />
            Hide empty
          </label>
        </div>
      </header>

      {ws.loading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : (
        <div className="columns-1 md:columns-2 2xl:columns-3 gap-5 [column-fill:_balance]">
          {inbox.length > 0 && (
            <CompanyCard title="Inbox" color="var(--color-muted)" onOpen={() => onNavigate({ kind: 'inbox' })}>
              <ProjectCard ws={ws} project={null} name="Unsorted" onNavigate={onNavigate} />
            </CompanyCard>
          )}

          {companies.map((c) => {
            const projects = ws.projects
              .filter((p) => p.company_id === c.id && !p.archived)
              .sort((a, b) => a.position - b.position)
              .filter((p) => !hideEmpty || open.some((t) => t.project_id === p.id))
            if (hideEmpty && !projects.length) return null
            return (
              <CompanyCard key={c.id} title={c.name} color={c.color} company={c}
                count={open.filter((t) => projects.some((p) => p.id === t.project_id)).length}
                onOpen={() => onNavigate({ kind: 'company', id: c.id })}
                mail={<MailCheckButton company={c} tasks={ws.tasks}
                  projectIds={new Set(ws.projects.filter((p) => p.company_id === c.id).map((p) => p.id))} />}>
                {projects.map((p) => <ProjectCard key={p.id} ws={ws} project={p} name={p.name} onNavigate={onNavigate} />)}
                {!projects.length && <p className="px-1 text-sm text-muted">No projects yet.</p>}
              </CompanyCard>
            )
          })}

          {loose.length > 0 && (
            <CompanyCard title="Other projects" color="var(--color-muted)">
              {loose.map((p) => <ProjectCard key={p.id} ws={ws} project={p} name={p.name} onNavigate={onNavigate} />)}
            </CompanyCard>
          )}
        </div>
      )}
    </div>
  )
}

function CompanyCard({ title, color, count, company, onOpen, mail, children }: {
  title: string; color: string; count?: number; company?: Company; onOpen?: () => void; mail?: ReactNode; children: ReactNode
}) {
  return (
    <section className="mb-5 break-inside-avoid rounded-2xl border border-line bg-panel p-3 shadow-sm"
      style={{ borderTop: `4px solid ${color}` }} aria-label={company?.name ?? title}>
      <header className="flex items-center gap-2 px-1 pb-3 pt-1">
        <button type="button" onClick={onOpen} disabled={!onOpen}
          className="text-base font-semibold uppercase tracking-wide text-ink hover:text-accent disabled:hover:text-ink">
          {title}
        </button>
        {count ? <span className="rounded-full bg-hover px-2 py-0.5 text-xs text-muted">{count}</span> : null}
        {mail && <span className="ml-auto">{mail}</span>}
      </header>
      <div className="space-y-3">{children}</div>
    </section>
  )
}

function ProjectCard({ ws, project, name, onNavigate }: {
  ws: Workspace; project: Project | null; name: string; onNavigate: (v: View) => void
}) {
  const items = ws.tasks
    .filter((t) => !t.done && t.project_id === (project?.id ?? null))
    .sort(byPosition)
  const brand = project ? projectBrand(project, ws.companies) : null

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2"
        style={brand ? { backgroundColor: brand.bg, color: brand.fg, borderColor: brand.bg } : undefined}>
        <button type="button" disabled={!project}
          onClick={() => project && onNavigate({ kind: 'project', id: project.id })}
          className={`flex-1 truncate text-left text-sm font-semibold ${brand ? 'hover:underline' : 'text-ink hover:text-accent disabled:hover:text-ink'}`}>
          {name}
        </button>
        <OrderButton tasks={items} onReorder={ws.reorderTasks} color={brand?.fg} />
        <span className={`text-[0.6875rem] font-medium uppercase tracking-wide ${brand ? '' : 'text-muted'}`}>To do · {items.length}</span>
      </div>
      <div className="space-y-1 p-2">
        {items.length > 0 && (
          <SortableTaskList tasks={items} onReorder={ws.reorderTasks} compact showProject={false}
            projects={ws.projects} companies={ws.companies}
            onUpdate={ws.updateTask} onDelete={ws.deleteTask} />
        )}
        <MiniAdd ws={ws} project={project} />
      </div>
    </div>
  )
}

function MiniAdd({ ws, project }: { ws: Workspace; project: Project | null }) {
  const [value, setValue] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const parsed = parseQuickAdd(value, ws.projects, ws.companies, project?.company_id)
    if (!parsed.title) return
    ws.addTask({
      title: parsed.title,
      priority: (parsed.priority ?? 4) as Priority,
      project_id: parsed.projectId !== undefined ? parsed.projectId : project?.id ?? null,
      due_date: parsed.dueDate ?? null,
    })
    setValue('')
  }
  return (
    <form onSubmit={submit}>
      <input value={value} onChange={(e) => setValue(e.target.value)} enterKeyHint="done"
        placeholder="+ Add task" aria-label={`Add task to ${project?.name ?? 'Inbox'}`}
        className="w-full rounded-md bg-transparent px-2 py-1.5 text-base sm:text-sm text-ink placeholder:text-muted outline-none hover:bg-hover focus:bg-hover" />
    </form>
  )
}
