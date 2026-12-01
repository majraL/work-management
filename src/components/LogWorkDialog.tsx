import { useEffect, useRef, useState, type FormEvent } from 'react'
import { isoDate } from '../lib/dates'
import type { Company, NewTimeEntry, Project } from '../lib/types'

export interface LogWorkDraft {
  /** Set when editing an existing entry. */
  entryId?: string
  task_id: string | null
  project_id: string
  work_date?: string
  hours?: number
  description?: string
  /** Shown as context, e.g. the task title. */
  heading?: string
}

interface Props {
  draft: LogWorkDraft
  /** Projects you can pick from (the tracked company's projects). */
  projects: Project[]
  companies: Company[]
  onSave: (entry: NewTimeEntry, entryId?: string) => void
  onClose: () => void
}

const QUICK_HOURS = [0.5, 1, 1.5, 2, 3, 4, 6, 8]

export function LogWorkDialog({ draft, projects, companies, onSave, onClose }: Props) {
  const [date, setDate] = useState(draft.work_date ?? isoDate())
  const [hours, setHours] = useState(draft.hours ? String(draft.hours) : '')
  const [description, setDescription] = useState(draft.description ?? '')
  const [projectId, setProjectId] = useState(draft.project_id)
  const hoursRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    hoursRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const h = Number(hours.replace(',', '.'))
  const valid = h > 0 && h <= 24 && Boolean(date) && Boolean(projectId)
  const companyOf = (p: Project) => companies.find((c) => c.id === p.company_id)?.name

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    onSave({
      project_id: projectId,
      task_id: draft.task_id,
      work_date: date,
      hours: Math.round(h * 100) / 100,
      description: description.trim(),
    }, draft.entryId)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label="Log work">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <form onSubmit={submit}
        className="relative w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-panel p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-ink">{draft.entryId ? 'Edit work log' : 'Log work'}</h2>
          {draft.heading && <p className="text-sm text-muted truncate">✓ {draft.heading}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-muted">Day
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="field mt-1" />
          </label>
          <label className="text-xs text-muted">Hours
            <input ref={hoursRef} inputMode="decimal" required value={hours} placeholder="e.g. 1.5"
              onChange={(e) => setHours(e.target.value)} className="field mt-1" />
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_HOURS.map((q) => (
            <button key={q} type="button" onClick={() => setHours(String(q))}
              className={`chip ${h === q ? 'chip-on' : ''}`}>{q}h</button>
          ))}
        </div>

        <label className="block text-xs text-muted">What did you do?
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={500}
            placeholder="Short description" className="field mt-1 resize-none" />
        </label>

        {projects.length > 1 && (
          <label className="block text-xs text-muted">Project
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="field mt-1">
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{companyOf(p) ? `${companyOf(p)} / ` : ''}{p.name}</option>
              ))}
            </select>
          </label>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>{draft.entryId ? 'Cancel' : 'Skip'}</button>
          <button type="submit" className="btn-primary" disabled={!valid}>Save</button>
        </div>
      </form>
    </div>
  )
}
