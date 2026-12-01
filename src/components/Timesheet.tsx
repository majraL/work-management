import { useMemo, useState } from 'react'
import { addDays, isoDate } from '../lib/dates'
import type { TimeEntry } from '../lib/types'
import type { Workspace } from '../hooks/useWorkspace'
import type { LogWorkDraft } from './LogWorkDialog'

interface Props {
  ws: Workspace
  onLog: (draft: LogWorkDraft) => void
}

type Range = 'this-week' | 'last-week' | 'this-month' | 'last-month'

const RANGES: { value: Range; label: string }[] = [
  { value: 'this-week', label: 'This week' },
  { value: 'last-week', label: 'Last week' },
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
]

function rangeBounds(range: Range): [string, string] {
  const now = new Date()
  const monday = addDays(-((now.getDay() + 6) % 7)) // weeks start on Monday
  if (range === 'this-week') return [monday, addDays(6, parseDate(monday))]
  if (range === 'last-week') { const m = addDays(-7, parseDate(monday)); return [m, addDays(6, parseDate(m))] }
  const y = now.getFullYear(), m = now.getMonth() - (range === 'last-month' ? 1 : 0)
  return [isoDate(new Date(y, m, 1)), isoDate(new Date(y, m + 1, 0))]
}

function parseDate(d: string) { const [y, m, day] = d.split('-').map(Number); return new Date(y, m - 1, day) }
/** 01.12.2026 */
const hrDate = (d: string) => d.split('-').reverse().join('.')
const fmtHours = (h: number) => `${Number(h.toFixed(2))}h`

export function Timesheet({ ws, onLog }: Props) {
  const tracked = ws.companies.filter((c) => c.track_time)
  const [companyId, setCompanyId] = useState<string>(() => tracked[0]?.id ?? '')
  const [range, setRange] = useState<Range>('this-week')
  const [copied, setCopied] = useState<string | null>(null)

  const company = tracked.find((c) => c.id === companyId) ?? tracked[0]
  const projects = ws.projects.filter((p) => p.company_id === company?.id)
  const projectName = (id: string) => ws.projects.find((p) => p.id === id)?.name ?? '—'
  const [from, to] = rangeBounds(range)

  const days = useMemo(() => {
    const ids = new Set(projects.map((p) => p.id))
    const inRange = ws.entries.filter((e) => ids.has(e.project_id) && e.work_date >= from && e.work_date <= to)
    const map = new Map<string, TimeEntry[]>()
    for (const e of inRange) map.set(e.work_date, [...(map.get(e.work_date) ?? []), e])
    return [...map.entries()].sort(([a], [b]) => b.localeCompare(a))
  }, [ws.entries, projects, from, to])

  const total = days.reduce((n, [, es]) => n + es.reduce((m, e) => m + e.hours, 0), 0)

  const dayLine = (date: string, es: TimeEntry[]) =>
    `${hrDate(date)} - ${fmtHours(es.reduce((n, e) => n + e.hours, 0))} - ` +
    es.map((e) => (projects.length > 1 ? `${projectName(e.project_id)}: ` : '') + (e.description || '(no description)')).join('; ')

  async function copy(key: string, text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(null), 1500) } catch { /* clipboard blocked */ }
  }

  if (!company) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 text-sm text-muted">
        No company tracks hours yet. Open a company → Edit → turn on “Track hours”.
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6 sm:px-8 sm:py-10">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <h1 className="text-2xl font-semibold text-ink">Timesheet</h1>
          <p className="text-sm text-muted">{hrDate(from)} – {hrDate(to)} · <strong className="text-ink">{fmtHours(total)}</strong></p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tracked.length > 1 && (
            <select value={company.id} onChange={(e) => setCompanyId(e.target.value)} className="field w-auto">
              {tracked.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <select value={range} onChange={(e) => setRange(e.target.value as Range)} className="field w-auto">
            {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
          <button type="button" className="btn-primary" disabled={!projects.length}
            onClick={() => projects[0] && onLog({ task_id: null, project_id: projects[0].id, heading: company.name })}>
            + Log time
          </button>
        </div>
      </header>

      {days.length > 0 && (
        <button type="button" className="btn-ghost text-sm" onClick={() => copy('all', days.map(([d, es]) => dayLine(d, es)).join('\n'))}>
          {copied === 'all' ? '✓ Copied' : '⧉ Copy all days'}
        </button>
      )}

      {!days.length && (
        <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
          Nothing logged for {company.name} in this period. Finishing a {company.name} task asks for a log.
        </p>
      )}

      <div className="space-y-4">
        {days.map(([date, es]) => {
          const dayTotal = es.reduce((n, e) => n + e.hours, 0)
          return (
            <section key={date} className="rounded-xl border border-line bg-surface">
              <header className="flex items-center gap-3 border-b border-line px-4 py-2.5">
                <span className="font-semibold text-ink">
                  {parseDate(date).toLocaleDateString(undefined, { weekday: 'short' })} {hrDate(date)}
                </span>
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">{fmtHours(dayTotal)}</span>
                <button type="button" className="ml-auto text-xs text-muted hover:text-ink" onClick={() => copy(date, dayLine(date, es))}>
                  {copied === date ? '✓ Copied' : '⧉ Copy'}
                </button>
              </header>
              <ul className="divide-y divide-line">
                {es.map((e) => (
                  <li key={e.id} className="group flex items-start gap-3 px-4 py-2.5 text-sm">
                    <span className="w-12 shrink-0 font-medium tabular-nums text-ink">{fmtHours(e.hours)}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-ink break-words">{e.description || <em className="text-muted">No description</em>}</span>
                      {projects.length > 1 && <span className="text-xs text-muted">{projectName(e.project_id)}</span>}
                    </span>
                    <span className="flex shrink-0 gap-1 sm:opacity-0 sm:group-hover:opacity-100 transition">
                      <button type="button" className="text-xs text-muted hover:text-ink px-1"
                        onClick={() => onLog({ entryId: e.id, task_id: e.task_id, project_id: e.project_id, work_date: e.work_date, hours: e.hours, description: e.description })}>
                        Edit
                      </button>
                      <button type="button" className="text-xs text-red-500 hover:text-red-600 px-1" onClick={() => ws.deleteEntry(e.id)}>
                        Delete
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}

