import { useState } from 'react'
import type { Company, Project, Task } from '../lib/types'
import { TaskItem } from './TaskItem'

interface Props {
  title?: string
  tasks: Task[]
  projects: Project[]
  companies: Company[]
  showProject: boolean
  compact?: boolean
  collapsible?: boolean
  tone?: 'default' | 'danger'
  onUpdate: (id: string, patch: Partial<Task>) => void
  onDelete: (id: string) => void
}

export function TaskSection({ title, tasks, collapsible, tone = 'default', ...rest }: Props) {
  const [collapsed, setCollapsed] = useState(Boolean(collapsible))
  if (!tasks.length) return null

  return (
    <section className="space-y-2">
      {title && (
        <button type="button" disabled={!collapsible} onClick={() => setCollapsed(!collapsed)}
          className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-wide ${tone === 'danger' ? 'text-red-500' : 'text-muted'}`}>
          {collapsible && <span className={`transition ${collapsed ? '' : 'rotate-90'}`}>›</span>}
          {title}
          <span className="font-normal">{tasks.length}</span>
        </button>
      )}
      {!collapsed && (
        <ul className="space-y-2">
          {tasks.map((t) => <TaskItem key={t.id} task={t} {...rest} />)}
        </ul>
      )}
    </section>
  )
}
