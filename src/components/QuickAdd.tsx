import { useRef, useState, type FormEvent } from 'react'
import { parseQuickAdd } from '../lib/quickAdd'
import type { Company, NewTask, Priority, Project } from '../lib/types'

interface Props {
  projects: Project[]
  companies: Company[]
  /** Company on screen, used to pick between projects with the same name (e.g. "Other"). */
  companyId?: string | null
  defaults: { project_id: string | null; due_date: string | null }
  onAdd: (task: NewTask) => void
}

export function QuickAdd({ projects, companies, companyId, defaults, onAdd }: Props) {
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseQuickAdd(value, projects, companies, companyId)
    if (!parsed.title) return
    onAdd({
      title: parsed.title,
      priority: (parsed.priority ?? 4) as Priority,
      project_id: parsed.projectId !== undefined ? parsed.projectId : defaults.project_id,
      due_date: parsed.dueDate !== undefined ? parsed.dueDate : defaults.due_date,
    })
    setValue('')
    inputRef.current?.focus()
  }

  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Add a task…  !1 #project today"
        enterKeyHint="done"
        className="field flex-1"
        aria-label="New task"
      />
      <button type="submit" className="btn-primary shrink-0" disabled={!value.trim()}>Add</button>
    </form>
  )
}
