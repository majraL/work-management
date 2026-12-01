/** Local date as YYYY-MM-DD (not UTC, so "today" matches your clock). */
export function isoDate(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(days: number, from: Date = new Date()): string {
  const d = new Date(from)
  d.setDate(d.getDate() + days)
  return isoDate(d)
}

export function formatDue(due: string): { label: string; tone: 'overdue' | 'today' | 'soon' | 'later' } {
  const today = isoDate()
  if (due < today) return { label: relative(due), tone: 'overdue' }
  if (due === today) return { label: 'Today', tone: 'today' }
  if (due === addDays(1)) return { label: 'Tomorrow', tone: 'soon' }
  return { label: relative(due), tone: due <= addDays(7) ? 'soon' : 'later' }
}

function relative(due: string): string {
  const [y, m, d] = due.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const sameYear = y === new Date().getFullYear()
  return date.toLocaleDateString(undefined, {
    weekday: due > isoDate() && due <= addDays(6) ? 'short' : undefined,
    day: 'numeric',
    month: 'short',
    year: sameYear ? undefined : 'numeric',
  })
}
