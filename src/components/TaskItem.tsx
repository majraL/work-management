import { useEffect, useState } from 'react'
import { formatDue } from '../lib/dates'
import { PRIORITIES, type Company, type Priority, type Project, type Task } from '../lib/types'

interface Props {
  task: Task
  projects: Project[]
  companies: Company[]
  showProject: boolean
  /** Tighter row for the Overview cards. */
  compact?: boolean
  onUpdate: (id: string, patch: Partial<Task>) => void
  onDelete: (id: string) => void
}

const TONE: Record<string, string> = {
  overdue: 'text-red-500',
  today: 'text-emerald-600 dark:text-emerald-400',
  soon: 'text-amber-600 dark:text-amber-400',
  later: 'text-muted',
}

export function TaskItem({ task, projects, companies, showProject, compact, onUpdate, onDelete }: Props) {
  const [open, setOpen] = useState(false)
  const project = projects.find((p) => p.id === task.project_id)
  const company = project && companies.find((c) => c.id === project.company_id)
  const prio = PRIORITIES.find((p) => p.value === task.priority)!
  const due = task.due_date ? formatDue(task.due_date) : null
  const pending = task.id.startsWith('temp-')

  return (
    <li
      className={`group overflow-hidden border-solid transition ${compact ? 'rounded-md' : 'rounded-xl border border-line'} ${pending ? 'opacity-60' : ''}`}
      style={{
        borderLeftWidth: 4,
        borderLeftColor: task.done ? 'var(--color-line)' : prio.color,
        backgroundColor: task.done || task.priority === 4
          ? 'var(--color-surface)'
          : `color-mix(in srgb, ${prio.color} ${compact ? 12 : 8}%, var(--color-surface))`,
      }}
    >
      <div className={`flex items-start ${compact ? 'gap-2 px-2 py-1.5' : 'gap-3 px-3 py-2.5'}`}>
        <button
          type="button"
          aria-label={task.done ? 'Mark as not done' : 'Mark as done'}
          disabled={pending}
          onClick={() => onUpdate(task.id, { done: !task.done })}
          className={`${compact ? 'mt-px size-4' : 'mt-0.5 size-5'} shrink-0 rounded-full border-2 grid place-items-center transition`}
          style={{ borderColor: prio.color, backgroundColor: task.done ? prio.color : 'transparent' }}
        >
          {task.done && <svg viewBox="0 0 12 12" className="size-3 text-white"><path d="M2.5 6.5l2.2 2.2 4.8-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
        </button>

        <button type="button" disabled={pending} onClick={() => setOpen(!open)} className="flex-1 min-w-0 text-left">
          <span className={`block ${compact ? 'text-sm' : 'text-[0.9375rem]'} leading-snug break-words ${task.done ? 'line-through text-muted' : 'text-ink'}`}>
            {task.title}
          </span>
          {(due || (showProject && project) || task.notes) && (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
              {due && !task.done && <span className={TONE[due.tone]}>{due.label}</span>}
              {showProject && project && (
                <span className="inline-flex items-center gap-1 text-muted">
                  <span className="size-2 rounded-full" style={{ backgroundColor: project.color }} />
                  {company ? <>{company.name}<span className="opacity-50">/</span>{project.name}</> : project.name}
                </span>
              )}
              {task.notes && <span className="text-muted">≡ note</span>}
            </span>
          )}
        </button>
      </div>

      {open && (
        <TaskEditor task={task} projects={projects} companies={companies} onUpdate={onUpdate}
          onDelete={(id) => { setOpen(false); onDelete(id) }} />
      )}
    </li>
  )
}

function TaskEditor({ task, projects, companies, onUpdate, onDelete }: Omit<Props, 'showProject'>) {
  const visible = projects.filter((p) => !p.archived || p.id === task.project_id)
  const groups = [
    ...companies.map((c) => ({ key: c.id, label: c.name, items: visible.filter((p) => p.company_id === c.id) })),
    { key: 'none', label: 'No company', items: visible.filter((p) => !p.company_id) },
  ].filter((g) => g.items.length)

  const [title, setTitle] = useState(task.title)
  const [notes, setNotes] = useState(task.notes)
  useEffect(() => { setTitle(task.title); setNotes(task.notes) }, [task.title, task.notes])

  const saveText = () => {
    const patch: Partial<Task> = {}
    if (title.trim() && title !== task.title) patch.title = title.trim()
    if (notes !== task.notes) patch.notes = notes
    if (Object.keys(patch).length) onUpdate(task.id, patch)
  }

  return (
    <div className="border-t border-line px-3 py-3 space-y-3">
      <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={saveText}
        className="field" aria-label="Title" />
      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={saveText}
        rows={3} placeholder="Notes" className="field resize-y" aria-label="Notes" />

      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Priority">
        {PRIORITIES.map((p) => (
          <button key={p.value} type="button" role="radio" aria-checked={task.priority === p.value}
            onClick={() => onUpdate(task.id, { priority: p.value as Priority })}
            className={`chip ${task.priority === p.value ? 'chip-on' : ''}`}>
            <span className="size-2 rounded-full" style={{ backgroundColor: p.color }} />{p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label className="text-xs text-muted">Due date
          <input type="date" value={task.due_date ?? ''}
            onChange={(e) => onUpdate(task.id, { due_date: e.target.value || null })}
            className="field mt-1" />
        </label>
        <label className="text-xs text-muted">Project
          <select value={task.project_id ?? ''}
            onChange={(e) => onUpdate(task.id, { project_id: e.target.value || null })}
            className="field mt-1">
            <option value="">Inbox</option>
            {groups.map((g) => (
              <optgroup key={g.key} label={g.label}>
                {g.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      </div>

      <div className="flex justify-end">
        <button type="button" onClick={() => onDelete(task.id)} className="text-sm text-red-500 hover:text-red-600">
          Delete task
        </button>
      </div>
    </div>
  )
}
