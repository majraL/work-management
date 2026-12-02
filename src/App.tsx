import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthScreen, SetupScreen } from './components/AuthScreen'
import { Board } from './components/Board'
import { LogWorkDialog, type LogWorkDraft } from './components/LogWorkDialog'
import { Overview } from './components/Overview'
import { Sidebar, SidebarIcon } from './components/Sidebar'
import { Timesheet } from './components/Timesheet'
import { useAuth } from './hooks/useAuth'
import { useWorkspace } from './hooks/useWorkspace'
import { isConfigured, supabase } from './lib/supabase'
import type { Task, View } from './lib/types'

const VIEW_KEY = 'wm:view:v2'
const COLLAPSED_KEY = 'wm:sidebar-collapsed'

function loadView(): View {
  try {
    const raw = localStorage.getItem(VIEW_KEY)
    if (raw) return JSON.parse(raw) as View
  } catch { /* storage unavailable */ }
  return { kind: 'overview' }
}

export default function App() {
  const { session, ready } = useAuth()
  if (!isConfigured) return <SetupScreen />
  if (!ready) return null
  if (!session) return <AuthScreen />
  return <Workspace userId={session.user.id} />
}

function Workspace({ userId }: { userId: string }) {
  const base = useWorkspace(userId)
  const [logDraft, setLogDraft] = useState<LogWorkDraft | null>(null)

  // Finishing a task in a company that tracks hours opens the work-log dialog.
  const updateTask = useCallback((id: string, patch: Partial<Task>) => {
    const saving = base.updateTask(id, patch)
    if (patch.done !== true) return saving
    const task = base.tasks.find((t) => t.id === id)
    const project = task && base.projects.find((p) => p.id === task.project_id)
    const company = project && base.companies.find((c) => c.id === project.company_id)
    if (task && project && company?.track_time) {
      setLogDraft({ task_id: task.id, project_id: project.id, heading: task.title, description: task.title })
    }
    return saving
  }, [base])
  const ws = useMemo(() => ({ ...base, updateTask }), [base, updateTask])

  const logProjects = useMemo(() => {
    if (!logDraft) return []
    const project = ws.projects.find((p) => p.id === logDraft.project_id)
    return ws.projects.filter((p) => p.company_id === project?.company_id && (!p.archived || p.id === logDraft.project_id))
  }, [logDraft, ws.projects])
  const [view, setView] = useState<View>(loadView)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)) } catch { /* ignore */ }
  }, [view])

  // A deleted project shouldn't leave you on a dead page.
  useEffect(() => {
    const gone = (view.kind === 'project' && !ws.projects.some((p) => p.id === view.id))
      || (view.kind === 'company' && !ws.companies.some((c) => c.id === view.id))
    if (!ws.loading && gone) {
      setView({ kind: 'overview' })
    }
  }, [ws.loading, ws.projects, ws.companies, view])

  const select = (v: View) => { setView(v); setMenuOpen(false) }

  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(COLLAPSED_KEY) === '1' } catch { return false }
  })
  useEffect(() => {
    try { localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0') } catch { /* ignore */ }
  }, [collapsed])

  const sidebar = (onCollapse?: () => void) => (
    <Sidebar view={view} companies={ws.companies} showTimesheet={ws.companies.some((c) => c.track_time)} projects={ws.projects} tasks={ws.tasks} onSelect={select}
      onAddCompany={ws.addCompany} onSignOut={() => supabase.auth.signOut()} onCollapse={onCollapse} />
  )

  return (
    <div className="min-h-dvh bg-canvas md:flex">
      {/* Desktop sidebar — collapses to a thin rail */}
      {collapsed ? (
        <aside className="hidden md:flex w-12 shrink-0 flex-col items-center border-r border-line bg-panel h-dvh sticky top-0 py-4">
          <button type="button" aria-label="Expand sidebar" title="Expand sidebar" onClick={() => setCollapsed(false)}
            className="size-8 rounded-md grid place-items-center text-muted hover:bg-hover hover:text-ink">
            <SidebarIcon />
          </button>
        </aside>
      ) : (
        <aside className="hidden md:block w-64 shrink-0 border-r border-line bg-panel h-dvh sticky top-0">
          {sidebar(() => setCollapsed(true))}
        </aside>
      )}

      {/* Mobile top bar + drawer */}
      <div className="md:hidden sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-panel/90 backdrop-blur px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button type="button" aria-label="Open menu" onClick={() => setMenuOpen(true)}
          className="size-9 -ml-1 rounded-lg grid place-items-center text-ink hover:bg-hover">
          <svg viewBox="0 0 20 20" className="size-5"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </button>
        <span className="font-semibold text-ink">Work Management</span>
      </div>
      {menuOpen && (
        <div className="md:hidden fixed inset-0 z-30">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-panel shadow-xl pt-[env(safe-area-inset-top)]">
            {sidebar()}
          </aside>
        </div>
      )}

      <main className="flex-1 min-w-0 pb-[env(safe-area-inset-bottom)]">
        {ws.error && (
          <div className="mx-4 mt-4 flex items-center gap-3 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
            <span className="flex-1">{ws.error}</span>
            <button type="button" onClick={ws.clearError} aria-label="Dismiss">✕</button>
          </div>
        )}
        {view.kind === 'overview'
          ? <Overview ws={ws} onNavigate={select} />
          : view.kind === 'timesheet'
            ? <Timesheet ws={ws} onLog={setLogDraft} />
            : <Board key={JSON.stringify(view)} view={view} ws={ws} onNavigate={select} />}
      </main>

      {logDraft && (
        <LogWorkDialog draft={logDraft} projects={logProjects} companies={ws.companies}
          onClose={() => setLogDraft(null)}
          onSave={(entry, entryId) => (entryId ? ws.updateEntry(entryId, entry) : ws.addEntry(entry))} />
      )}
    </div>
  )
}
