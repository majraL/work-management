import { addDays } from './dates'
import type { Company, Priority, Project } from './types'

export interface Parsed {
  title: string
  priority?: Priority
  projectId?: string | null
  dueDate?: string | null
}

const DAY_WORDS: Record<string, number> = {
  today: 0, danas: 0,
  tomorrow: 1, sutra: 1,
}

const norm = (s: string) => s.toLowerCase().replace(/[-_]/g, ' ')

/**
 * Find a project from a `#tag`:
 *   #agropool          project name prefix (prefers the company you're looking at)
 *   #netiva/agropool   company/project
 *   #netiva            company → its first project
 */
function resolveTag(tag: string, projects: Project[], companies: Company[], preferCompanyId?: string | null) {
  const live = projects.filter((p) => !p.archived)
  const byCompany = (cid: string) => live.filter((p) => p.company_id === cid).sort((a, b) => a.position - b.position)

  if (tag.includes('/')) {
    const [cTag, pTag] = tag.split('/', 2).map(norm)
    const company = companies.find((c) => norm(c.name).startsWith(cTag))
    if (!company) return undefined
    return byCompany(company.id).find((p) => norm(p.name).startsWith(pTag))
  }

  const needle = norm(tag)
  const matches = live.filter((p) => norm(p.name).startsWith(needle))
  const preferred = matches.find((p) => p.company_id === preferCompanyId)
  if (preferred) return preferred
  if (matches.length) return matches[0]

  const company = companies.find((c) => !c.archived && norm(c.name).startsWith(needle))
  return company ? byCompany(company.id)[0] : undefined
}

/**
 * Quick-add shorthand, so typing on the phone stays fast:
 *   !1 !2 !3      priority high / medium / low
 *   #tag          project (see resolveTag)
 *   today, tomorrow (danas, sutra) — due date
 *   @2026-12-24   specific due date
 */
export function parseQuickAdd(
  input: string,
  projects: Project[],
  companies: Company[] = [],
  preferCompanyId?: string | null,
): Parsed {
  const out: Parsed = { title: '' }
  const words: string[] = []

  for (const raw of input.trim().split(/\s+/)) {
    const word = raw.toLowerCase()
    const prio = /^!([1-3])$/.exec(word)
    if (prio) { out.priority = Number(prio[1]) as Priority; continue }

    if (word.startsWith('#') && word.length > 1) {
      const match = resolveTag(word.slice(1), projects, companies, preferCompanyId)
      if (match) { out.projectId = match.id; continue }
    }

    if (word in DAY_WORDS) { out.dueDate = addDays(DAY_WORDS[word]); continue }

    const at = /^@(\d{4}-\d{2}-\d{2})$/.exec(word)
    if (at && !Number.isNaN(Date.parse(at[1]))) { out.dueDate = at[1]; continue }

    words.push(raw)
  }

  out.title = words.join(' ')
  return out
}
