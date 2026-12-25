import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { hasOwnColor } from '../lib/color'
import { isoDate } from '../lib/dates'
import { activeTasks } from '../lib/sort'
import { PROJECT_COLORS, type Company, type Project, type Task, type View } from '../lib/types'

interface Props {
  view: View
  companies: Company[]
  projects: Project[]
  tasks: Task[]
  showTimesheet: boolean
  onSelect: (view: View) => void
  onAddCompany: (name: string, color: string) => Promise<Company | null>
  onSignOut: () => void
  /** Desktop only: hide the sidebar down to a thin rail. */
  onCollapse?: () => void
}

const EXPANDED_KEY = 'wm:expanded'

function loadExpanded(): Record<string, boolean> {
  try { return JSON.parse(localStorage.getItem(EXPANDED_KEY) ?? '{}') } catch { return {} }
}

export function Sidebar({ view, companies, projects, tasks, showTimesheet, onSelect, onAddCompany, onSignOut, onCollapse }: Props) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>(loadExpanded)

  useEffect(() => {
    try { localStorage.setItem(EXPANDED_KEY, JSON.stringify(expanded)) } catch { /* ignore */ }
  }, [expanded])

  // Keep the company of the open project unfolded.
  const currentCompanyId = view.kind === 'company' ? view.id
    : view.kind === 'project' ? projects.find((p) => p.id === view.id)?.company_id ?? null : null
  useEffect(() => {
    if (currentCompanyId) setExpanded((e) => (e[currentCompanyId] === false ? { ...e, [currentCompanyId]: true } : e))
  }, [currentCompanyId])

  const today = isoDate()
  const open = tasks.filter((t) => !t.done)
  const openIn = (projectId: string) => open.filter((t) => t.project_id === projectId).length
  const counts = {
    tasks: activeTasks(tasks, projects, companies).length,
    today: open.filter((t) => t.due_date && t.due_date <= today).length,
    upcoming: open.filter((t) => t.due_date && t.due_date > today).length,
    inbox: open.filter((t) => !t.project_id).length,
  }

  const activeCompanies = companies.filter((c) => !c.archived)
  const projectsOf = (companyId: string | null) => projects
    .filter((p) => p.company_id === companyId && !p.archived)
    .sort((a, b) => a.position - b.position)
  const looseProjects = projectsOf(null)
  const archivedCompanies = companies.filter((c) => c.archived)
  const archivedProjects = projects.filter((p) => p.archived)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const color = PROJECT_COLORS[companies.length % PROJECT_COLORS.length]
    const company = await onAddCompany(name.trim(), color)
    setName('')
    setAdding(false)
    if (company) onSelect({ kind: 'company', id: company.id })
  }

  const is = (v: View) => v.kind === view.kind && ('id' in v ? 'id' in view && v.id === view.id : true)

  return (
    <nav className="flex h-full flex-col gap-6 p-4 text-sm">
      <div className="flex items-center gap-2 px-2">
        <div className="size-7 rounded-lg bg-accent grid place-items-center text-white text-sm font-semibold">W</div>
        <span className="flex-1 truncate font-semibold text-ink">Work Management</span>
        {onCollapse && (
          <button type="button" aria-label="Collapse sidebar" title="Collapse sidebar" onClick={onCollapse}
            className="size-7 -mr-1 rounded-md grid place-items-center text-muted hover:bg-hover hover:text-ink">
            <SidebarIcon />
          </button>
        )}
      </div>

      <ul className="space-y-0.5">
        <NavItem active={is({ kind: 'overview' })} onClick={() => onSelect({ kind: 'overview' })} icon="▤" label="Overview" />
        <NavItem active={is({ kind: 'tasks' })} onClick={() => onSelect({ kind: 'tasks' })} icon="☰" label="Tasks" count={counts.tasks} />
        <NavItem active={is({ kind: 'today' })} onClick={() => onSelect({ kind: 'today' })} icon="☀" label="Today" count={counts.today} />
        <NavItem active={is({ kind: 'upcoming' })} onClick={() => onSelect({ kind: 'upcoming' })} icon="▦" label="Upcoming" count={counts.upcoming} />
        <NavItem active={is({ kind: 'inbox' })} onClick={() => onSelect({ kind: 'inbox' })} icon="⇩" label="Inbox" count={counts.inbox} />
        {showTimesheet && <NavItem active={is({ kind: 'timesheet' })} onClick={() => onSelect({ kind: 'timesheet' })} icon="◷" label="Timesheet" />}
      </ul>

      <div className="space-y-1 min-h-0 flex-1 overflow-y-auto -mx-1 px-1">
        <div className="flex items-center justify-between px-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">Companies</span>
          <button type="button" aria-label="New company" onClick={() => setAdding(!adding)}
            className="size-6 rounded-md text-muted hover:bg-hover hover:text-ink text-base leading-none">+</button>
        </div>

        {adding && (
          <form onSubmit={submit} className="px-1 py-1">
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)}
              onBlur={() => !name && setAdding(false)}
              placeholder="Company name" className="field" />
          </form>
        )}

        <ul className="space-y-0.5">
          {activeCompanies.map((c) => {
            const items = projectsOf(c.id)
            const isOpen = expanded[c.id] !== false
            const total = items.reduce((n, p) => n + openIn(p.id), 0)
            return (
              <li key={c.id}>
                <div className={`flex items-center rounded-lg transition ${is({ kind: 'company', id: c.id }) ? 'bg-accent-soft' : 'hover:bg-hover'}`}>
                  <button type="button" aria-label={isOpen ? `Collapse ${c.name}` : `Expand ${c.name}`}
                    onClick={() => setExpanded((e) => ({ ...e, [c.id]: !isOpen }))}
                    className="w-6 self-stretch grid place-items-center text-muted hover:text-ink">
                    <span className={`text-xs transition ${isOpen ? 'rotate-90' : ''}`}>▸</span>
                  </button>
                  <button type="button" onClick={() => onSelect({ kind: 'company', id: c.id })}
                    className={`flex flex-1 min-w-0 items-center gap-2 py-1.5 pr-2 text-left font-medium ${is({ kind: 'company', id: c.id }) ? 'text-accent' : 'text-ink'}`}>
                    <span className="size-2.5 rounded-sm shrink-0" style={{ backgroundColor: c.color }} />
                    <span className="flex-1 truncate">{c.name}</span>
                    {!isOpen && total ? <span className="text-xs font-normal text-muted">{total}</span> : null}
                  </button>
                </div>
                {isOpen && (
                  <ul className="ml-6 mt-0.5 space-y-0.5 border-l border-line pl-2">
                    {items.map((p) => (
                      <NavItem key={p.id} active={is({ kind: 'project', id: p.id })}
                        onClick={() => onSelect({ kind: 'project', id: p.id })}
                        icon={hasOwnColor(p, companies)
                          ? <span className="inline-block size-2.5 rounded-sm" style={{ backgroundColor: p.color }} />
                          : <span className="inline-block size-2.5" />}
                        label={p.name} count={openIn(p.id)} />
                    ))}
                    {!items.length && <li className="px-2 py-1 text-xs text-muted">No projects</li>}
                  </ul>
                )}
              </li>
            )
          })}
          {!activeCompanies.length && !adding && (
            <li className="px-2 py-1 text-muted">No companies yet — tap + to add one.</li>
          )}
        </ul>

        {looseProjects.length > 0 && (
          <div className="pt-3">
            <span className="px-2 text-xs font-semibold uppercase tracking-wide text-muted">Other projects</span>
            <ul className="mt-1 space-y-0.5">
              {looseProjects.map((p) => (
                <NavItem key={p.id} active={is({ kind: 'project', id: p.id })}
                  onClick={() => onSelect({ kind: 'project', id: p.id })}
                  icon={<span className="size-2.5 rounded-full inline-block" style={{ backgroundColor: p.color }} />}
                  label={p.name} count={openIn(p.id)} />
              ))}
            </ul>
          </div>
        )}

        {archivedCompanies.length + archivedProjects.length > 0 && (
          <div className="pt-3">
            <button type="button" onClick={() => setShowArchived(!showArchived)} className="px-2 text-xs text-muted hover:text-ink">
              {showArchived ? 'Hide' : 'Show'} archived ({archivedCompanies.length + archivedProjects.length})
            </button>
            {showArchived && (
              <ul className="mt-1 space-y-0.5 opacity-70">
                {archivedCompanies.map((c) => (
                  <NavItem key={c.id} active={is({ kind: 'company', id: c.id })}
                    onClick={() => onSelect({ kind: 'company', id: c.id })}
                    icon={<span className="size-2.5 rounded-sm inline-block" style={{ backgroundColor: c.color }} />}
                    label={c.name} />
                ))}
                {archivedProjects.map((p) => (
                  <NavItem key={p.id} active={is({ kind: 'project', id: p.id })}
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

export function SidebarIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
      <path d="M7.5 3.5v13" />
    </svg>
  )
}

function NavItem({ active, onClick, icon, label, count }: {
  active: boolean; onClick: () => void; icon?: ReactNode; label: string; count?: number
}) {
  return (
    <li>
      <button type="button" onClick={onClick}
        className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition ${active ? 'bg-accent-soft text-accent font-medium' : 'text-ink hover:bg-hover'}`}>
        {icon !== undefined && <span className="w-4 text-center text-muted">{icon}</span>}
        <span className="flex-1 truncate">{label}</span>
        {count ? <span className="text-xs text-muted">{count}</span> : null}
      </button>
    </li>
  )
}
