import { useState, type FormEvent, type ReactNode } from 'react'
import { isoDate } from '../lib/dates'
import { PROJECT_COLORS, type Project, type Task, type View } from '../lib/types'

interface Props {
  view: View
  projects: Project[]
  tasks: Task[]
  onSelect: (view: View) => void
  onAddProject: (name: string, color: string) => Promise<Project | null>
  onSignOut: () => void
}

export function Sidebar({ view, projects, tasks, onSelect, onAddProject, onSignOut }: Props) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [showArchived, setShowArchived] = useState(false)

  const today = isoDate()
  const open = tasks.filter((t) => !t.done)
  const counts = {
    today: open.filter((t) => t.due_date && t.due_date <= today).length,
    upcoming: open.filter((t) => t.due_date && t.due_date > today).length,
    inbox: open.filter((t) => !t.project_id).length,
  }
  const active = projects.filter((p) => !p.archived)
  const archived = projects.filter((p) => p.archived)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const color = PROJECT_COLORS[projects.length % PROJECT_COLORS.length]
    const project = await onAddProject(name.trim(), color)
    setName('')
    setAdding(false)
    if (project) onSelect({ kind: 'project', id: project.id })
  }

  const isActive = (v: View) => v.kind === view.kind && (v.kind !== 'project' || (view.kind === 'project' && v.id === view.id))

  return (
    <nav className="flex h-full flex-col gap-6 p-4 text-sm">
      <div className="flex items-center gap-2 px-2">
        <div className="size-7 rounded-lg bg-accent grid place-items-center text-white text-sm font-semibold">W</div>
        <span className="font-semibold text-ink">Work Management</span>
      </div>

      <ul className="space-y-0.5">
        <NavItem active={isActive({ kind: 'today' })} onClick={() => onSelect({ kind: 'today' })} icon="☀" label="Today" count={counts.today} />
        <NavItem active={isActive({ kind: 'upcoming' })} onClick={() => onSelect({ kind: 'upcoming' })} icon="▦" label="Upcoming" count={counts.upcoming} />
        <NavItem active={isActive({ kind: 'inbox' })} onClick={() => onSelect({ kind: 'inbox' })} icon="⇩" label="Inbox" count={counts.inbox} />
      </ul>

      <div className="space-y-1 min-h-0 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between px-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">Projects</span>
          <button type="button" aria-label="New project" onClick={() => setAdding(!adding)}
            className="size-6 rounded-md text-muted hover:bg-hover hover:text-ink text-base leading-none">+</button>
        </div>

        {adding && (
          <form onSubmit={submit} className="px-1 py-1">
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)}
              onBlur={() => !name && setAdding(false)}
              placeholder="Project name" className="field" />
          </form>
        )}

        <ul className="space-y-0.5">
          {active.map((p) => (
            <NavItem key={p.id} active={isActive({ kind: 'project', id: p.id })}
              onClick={() => onSelect({ kind: 'project', id: p.id })}
              icon={<span className="size-2.5 rounded-full inline-block" style={{ backgroundColor: p.color }} />}
              label={p.name} count={open.filter((t) => t.project_id === p.id).length} />
          ))}
          {!active.length && !adding && (
            <li className="px-2 py-1 text-muted">No projects yet — tap + to add one.</li>
          )}
        </ul>

        {archived.length > 0 && (
          <div className="pt-2">
            <button type="button" onClick={() => setShowArchived(!showArchived)} className="px-2 text-xs text-muted hover:text-ink">
              {showArchived ? 'Hide' : 'Show'} archived ({archived.length})
            </button>
            {showArchived && (
              <ul className="mt-1 space-y-0.5 opacity-70">
                {archived.map((p) => (
                  <NavItem key={p.id} active={isActive({ kind: 'project', id: p.id })}
                    onClick={() => onSelect({ kind: 'project', id: p.id })}
                    icon={<span className="size-2.5 rounded-full inline-block" style={{ backgroundColor: p.color }} />}
                    label={p.name} />
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <button type="button" onClick={onSignOut} className="px-2 text-left text-xs text-muted hover:text-ink">Sign out</button>
    </nav>
  )
}

function NavItem({ active, onClick, icon, label, count }: {
  active: boolean; onClick: () => void; icon: ReactNode; label: string; count?: number
}) {
  return (
    <li>
      <button type="button" onClick={onClick}
        className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition ${active ? 'bg-accent-soft text-accent font-medium' : 'text-ink hover:bg-hover'}`}>
        <span className="w-4 text-center text-muted">{icon}</span>
        <span className="flex-1 truncate">{label}</span>
        {count ? <span className="text-xs text-muted">{count}</span> : null}
      </button>
    </li>
  )
}
