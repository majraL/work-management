import { useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type Ref } from 'react'
import { addDays, formatDue, isoDate } from '../lib/dates'
import { delegatePrompt, openInClaude } from '../lib/delegate'
import { PRIORITIES, type Company, type Priority, type Project, type Task } from '../lib/types'

interface Props {
  task: Task
  projects: Project[]
  companies: Company[]
  showProject: boolean
  /** Tighter row for the Overview cards. */
  compact?: boolean
  /** Drag & drop wiring from SortableTaskList. */
  sortable?: {
    ref: Ref<HTMLLIElement>
    style: CSSProperties
    handle: HTMLAttributes<HTMLElement>
    dragging: boolean
  }
  onUpdate: (id: string, patch: Partial<Task>) => void
  onDelete: (id: string) => void
}

const TONE: Record<string, string> = {
  overdue: 'text-red-500',
  today: 'text-emerald-600 dark:text-emerald-400',
  soon: 'text-amber-600 dark:text-amber-400',
  later: 'text-muted',
}

export function TaskItem({ task, projects, companies, showProject, compact, sortable, onUpdate, onDelete }: Props) {
  const [open, setOpen] = useState(false)
  const project = projects.find((p) => p.id === task.project_id)
  const company = project && companies.find((c) => c.id === project.company_id)
  const prio = PRIORITIES.find((p) => p.value === task.priority)!
  const due = task.due_date ? formatDue(task.due_date) : null
  const pending = task.id.startsWith('temp-')

  return (
    <li
      ref={sortable?.ref}
      className={`group overflow-hidden border-solid ${sortable?.dragging ? 'relative z-10 shadow-lg ring-1 ring-line' : 'transition'} ${compact ? 'rounded-md' : 'rounded-xl border border-line'} ${pending ? 'opacity-60' : ''}`}
      style={{
        ...sortable?.style,
        borderLeftWidth: 4,
        borderLeftColor: task.done ? 'var(--color-line)' : prio.color,
        backgroundColor: task.done || task.priority === 4
          ? 'var(--color-surface)'
          : `color-mix(in srgb, ${prio.color} ${compact ? 12 : 8}%, var(--color-surface))`,
      }}
    >
      <div className={`flex items-start ${compact ? 'gap-2 px-2 py-1.5' : 'gap-3 px-3 py-2.5'} ${sortable && !open ? 'touch-manipulation cursor-grab active:cursor-grabbing' : ''}`}
        {...(sortable && !open ? sortable.handle : {})}>
        {open ? (
          <div className="flex-1 min-w-0">
            <TitleInput task={task} onUpdate={onUpdate} onDone={() => setOpen(false)}
              className={`${compact ? 'text-sm' : 'text-[0.9375rem]'} leading-snug`} />
          {(due || (showProject && project) || task.notes || task.done || task.delegated_at || task.source === 'email') && (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
              {due && !task.done && <span className={TONE[due.tone]}>{due.label}</span>}
              {task.done && task.completed_at && <span className="text-muted">✓ {doneLabel(task.completed_at)}</span>}
              {showProject && project && (
                <span className="inline-flex items-center gap-1 text-muted">
                  <span className="size-2 rounded-full" style={{ backgroundColor: project.color }} />
                  {company ? <>{company.name}<span className="opacity-50">/</span>{project.name}</> : project.name}
                </span>
              )}
              {task.source === 'email' && <span className="text-muted" title="Created from an email">✉ mail</span>}
              {task.delegated_at && !task.done && <span className="font-medium text-accent">→ Claude</span>}
              {task.notes && <span className="text-muted">≡ note</span>}
            </span>
          )}
          </div>
        ) : (
          <button type="button" disabled={pending} onClick={() => setOpen(true)} className="flex-1 min-w-0 text-left">
            <span className={`block ${compact ? 'text-sm' : 'text-[0.9375rem]'} leading-snug break-words ${task.done ? 'line-through text-muted' : 'text-ink'}`}>
              {task.title}
            </span>
          {(due || (showProject && project) || task.notes || task.done || task.delegated_at || task.source === 'email') && (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
              {due && !task.done && <span className={TONE[due.tone]}>{due.label}</span>}
              {task.done && task.completed_at && <span className="text-muted">✓ {doneLabel(task.completed_at)}</span>}
              {showProject && project && (
                <span className="inline-flex items-center gap-1 text-muted">
                  <span className="size-2 rounded-full" style={{ backgroundColor: project.color }} />
                  {company ? <>{company.name}<span className="opacity-50">/</span>{project.name}</> : project.name}
                </span>
              )}
              {task.source === 'email' && <span className="text-muted" title="Created from an email">✉ mail</span>}
              {task.delegated_at && !task.done && <span className="font-medium text-accent">→ Claude</span>}
              {task.notes && <span className="text-muted">≡ note</span>}
            </span>
          )}
          </button>
        )}

        {!task.done && <PriorityDots task={task} compact={compact} onUpdate={onUpdate} disabled={pending} />}
        {!task.done && <DelegateButton task={task} project={project} company={company} compact={compact} disabled={pending} onUpdate={onUpdate} />}
        <DoneButton task={task} compact={compact} disabled={pending} onUpdate={onUpdate} />
      </div>

      {open && (
        <TaskEditor task={task} onUpdate={onUpdate} onClose={() => setOpen(false)}
          onDelete={(id) => { setOpen(false); onDelete(id) }} />
      )}
    </li>
  )
}

function TaskEditor({ task, onUpdate, onDelete, onClose }: Pick<Props, 'task' | 'onUpdate' | 'onDelete'> & { onClose: () => void }) {
  const [notes, setNotes] = useState(task.notes)
  const dateRef = useRef<HTMLInputElement>(null)
  useEffect(() => { setNotes(task.notes) }, [task.notes])

  const saveText = () => { if (notes !== task.notes) onUpdate(task.id, { notes }) }

  const today = isoDate()
  const tomorrow = addDays(1)
  const custom = task.due_date && task.due_date !== today && task.due_date !== tomorrow ? task.due_date : null
  const setDue = (d: string | null) => onUpdate(task.id, { due_date: d === task.due_date ? null : d })
  const openCalendar = () => {
    const el = dateRef.current
    if (!el) return
    try { el.showPicker() } catch { el.focus(); el.click() }
  }

  return (
    <div className="border-t border-line px-3 py-3 space-y-3">
      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={saveText}
        rows={3} placeholder="Notes" className="field resize-y" aria-label="Notes" />

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Due date">
        <button type="button" aria-pressed={task.due_date === today} onClick={() => setDue(today)}
          className={`chip ${task.due_date === today ? 'chip-on' : ''}`}>Today</button>
        <button type="button" aria-pressed={task.due_date === tomorrow} onClick={() => setDue(tomorrow)}
          className={`chip ${task.due_date === tomorrow ? 'chip-on' : ''}`}>Tomorrow</button>
        <span className="relative">
          <button type="button" aria-label="Pick a date" aria-pressed={Boolean(custom)} onClick={openCalendar}
            className={`chip ${custom ? 'chip-on' : ''}`}>
            <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true"><rect x="3" y="4.5" width="14" height="12.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M3 8.5h14M7 2.5v4M13 2.5v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            {custom && formatDue(custom).label}
          </button>
          <input ref={dateRef} type="date" tabIndex={-1} aria-hidden="true" value={task.due_date ?? ''}
            onChange={(e) => onUpdate(task.id, { due_date: e.target.value || null })}
            className="pointer-events-none absolute inset-0 opacity-0" />
        </span>
        {task.due_date && (
          <button type="button" onClick={() => onUpdate(task.id, { due_date: null })}
            className="text-xs text-muted hover:text-ink px-1">Clear</button>
        )}
        <button type="button" onClick={() => onDelete(task.id)} className="ml-auto text-sm text-red-500 hover:text-red-600">
          Delete task
        </button>
        <button type="button" onClick={onClose} className="btn-ghost">Done</button>
      </div>
    </div>
  )
}

/** Color-only priority picker in the task row; clicking the active color clears it. */
function PriorityDots({ task, compact, disabled, onUpdate }: {
  task: Task; compact?: boolean; disabled?: boolean; onUpdate: Props['onUpdate']
}) {
  return (
    <div className={`flex shrink-0 items-center self-center ${compact ? 'gap-1' : 'gap-1.5'}`} role="radiogroup" aria-label="Priority">
      {PRIORITIES.slice(0, 3).map((p) => {
        const on = task.priority === p.value
        return (
          <button key={p.value} type="button" role="radio" aria-checked={on} disabled={disabled}
            title={p.label} aria-label={`${p.label} priority`}
            onClick={() => onUpdate(task.id, { priority: (on ? 4 : p.value) as Priority })}
            className="grid place-items-center p-0.5">
            <span className={`block rounded-full transition ${compact ? 'size-4' : 'size-5'} ${on ? 'ring-2 ring-offset-1 ring-offset-surface' : 'opacity-30 hover:opacity-80'}`}
              style={{ backgroundColor: p.color, ['--tw-ring-color' as string]: p.color }} />
          </button>
        )
      })}
    </div>
  )
}

/** The row title becomes editable in place while the task is open. Enter or Esc closes. */
function TitleInput({ task, onUpdate, onDone, className }: {
  task: Task; onUpdate: Props['onUpdate']; onDone: () => void; className: string
}) {
  const [value, setValue] = useState(task.title)
  useEffect(() => { setValue(task.title) }, [task.title])
  const save = () => { if (value.trim() && value.trim() !== task.title) onUpdate(task.id, { title: value.trim() }) }
  return (
    <input value={value} onChange={(e) => setValue(e.target.value)} onBlur={save} autoFocus
      onKeyDown={(e) => {
        if (e.key === 'Enter') { save(); onDone() }
        if (e.key === 'Escape') { setValue(task.title); onDone() }
      }}
      aria-label="Task title"
      className={`block w-full rounded bg-transparent text-ink outline-none border-b border-dashed border-line focus:border-accent ${className} max-sm:text-base`} />
  )
}

/** ✓ sends the task to History; in History the same spot restores it. */
function DoneButton({ task, compact, disabled, onUpdate }: {
  task: Task; compact?: boolean; disabled?: boolean; onUpdate: Props['onUpdate']
}) {
  const size = compact ? 'size-6' : 'size-7'
  if (task.done) {
    return (
      <button type="button" disabled={disabled} title="Restore" aria-label="Restore task"
        onClick={() => onUpdate(task.id, { done: false })}
        className={`${size} shrink-0 self-center grid place-items-center rounded-full text-muted hover:bg-hover hover:text-ink transition`}>
        <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true"><path d="M4 9a6 6 0 1 1 1.8 4.3M4 4v5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    )
  }
  return (
    <button type="button" disabled={disabled} title="Done → History" aria-label="Mark as done"
      onClick={() => onUpdate(task.id, { done: true })}
      className={`${size} shrink-0 self-center grid place-items-center rounded-full border-2 border-line text-muted transition hover:border-emerald-500 hover:bg-emerald-500 hover:text-white`}>
      <svg viewBox="0 0 12 12" className="size-3" aria-hidden="true"><path d="M2.5 6.5l2.2 2.2 4.8-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  )
}

function doneLabel(completedAt: string): string {
  const d = new Date(completedAt)
  const day = isoDate(d)
  if (day === isoDate()) return 'Today'
  if (day === addDays(-1)) return 'Yesterday'
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}

/** Hand the task to Claude: marks it, copies the brief and opens Claude (the company's Claude Project when linked). */
function DelegateButton({ task, project, company, compact, disabled, onUpdate }: {
  task: Task; project?: Project; company?: Company; compact?: boolean; disabled?: boolean; onUpdate: Props['onUpdate']
}) {
  const [note, setNote] = useState<string | null>(null)
  const size = compact ? 'size-6' : 'size-7'
  const delegated = Boolean(task.delegated_at)

  function delegate() {
    const { copied, prefilled } = openInClaude(delegatePrompt(task, project, company), company)
    if (!delegated) onUpdate(task.id, { delegated_at: new Date().toISOString() })
    copied.then((ok) => {
      setNote(prefilled ? 'Opened in Claude' : ok ? 'Copied: paste in Claude' : 'Opened Claude')
      window.setTimeout(() => setNote(null), 2500)
    })
  }

  return (
    <span className="relative shrink-0 self-center">
      <button type="button" disabled={disabled} onClick={delegate}
        title={delegated ? 'Delegated to Claude: open again' : 'Delegate to Claude'} aria-label="Delegate to Claude"
        className={`${size} grid place-items-center rounded-full border-2 transition ${delegated
          ? 'border-accent bg-accent text-white'
          : 'border-line text-muted hover:border-accent hover:text-accent'}`}>
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true"><path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {note && (
        <span role="status" className="absolute right-full top-1/2 z-20 mr-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs text-canvas shadow">
          {note}
        </span>
      )}
    </span>
  )
}
