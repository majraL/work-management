export type Priority = 1 | 2 | 3 | 4

export interface Company {
  id: string
  name: string
  color: string
  position: number
  archived: boolean
  created_at: string
}

export interface Project {
  id: string
  company_id: string | null
  name: string
  color: string
  position: number
  archived: boolean
  created_at: string
}

export interface Task {
  id: string
  project_id: string | null
  title: string
  notes: string
  priority: Priority
  due_date: string | null
  done: boolean
  completed_at: string | null
  created_at: string
}

export type NewTask = Pick<Task, 'title' | 'project_id' | 'priority' | 'due_date'>

/** Which list is on screen. */
export type View =
  | { kind: 'overview' }
  | { kind: 'today' }
  | { kind: 'upcoming' }
  | { kind: 'inbox' }
  | { kind: 'company'; id: string }
  | { kind: 'project'; id: string }

export const PRIORITIES: { value: Priority; label: string; color: string }[] = [
  { value: 1, label: 'High', color: '#ef4444' },
  { value: 2, label: 'Medium', color: '#eab308' },
  { value: 3, label: 'Low', color: '#22c55e' },
  { value: 4, label: 'None', color: '#94a3b8' },
]

export const PROJECT_COLORS = [
  '#6366f1', '#ec4899', '#f97316', '#10b981', '#0ea5e9', '#a855f7', '#eab308', '#64748b',
]
