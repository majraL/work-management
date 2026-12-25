import type { Company, Project, Task } from './types'

/** Open tasks, leaving out archived projects and companies. */
export function activeTasks(tasks: Task[], projects: Project[], companies: Company[]): Task[] {
  const archivedCompanies = new Set(companies.filter((c) => c.archived).map((c) => c.id))
  const hidden = new Set(projects
    .filter((p) => p.archived || (p.company_id && archivedCompanies.has(p.company_id)))
    .map((p) => p.id))
  return tasks.filter((t) => !t.done && !(t.project_id && hidden.has(t.project_id)))
}

/** Priority first, then earliest due date, then newest. */
export function byPriority(a: Task, b: Task): number {
  if (a.priority !== b.priority) return a.priority - b.priority
  if (a.due_date !== b.due_date) {
    if (!a.due_date) return 1
    if (!b.due_date) return -1
    return a.due_date < b.due_date ? -1 : 1
  }
  return b.created_at.localeCompare(a.created_at)
}

/** Earliest due date first, then priority. */
export function byDueDate(a: Task, b: Task): number {
  if (a.due_date !== b.due_date) {
    if (!a.due_date) return 1
    if (!b.due_date) return -1
    return a.due_date < b.due_date ? -1 : 1
  }
  return a.priority - b.priority
}

export function byCompletedDesc(a: Task, b: Task): number {
  return (b.completed_at ?? '').localeCompare(a.completed_at ?? '')
}

/** Manual order (drag & drop / "Order"), oldest first as a tiebreak. */
export function byPosition(a: Task, b: Task): number {
  if (a.position !== b.position) return a.position - b.position
  return a.created_at.localeCompare(b.created_at)
}
