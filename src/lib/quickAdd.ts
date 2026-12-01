import { addDays } from './dates'
import type { Priority, Project } from './types'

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

/**
 * Quick-add shorthand, so typing on the phone stays fast:
 *   !1 !2 !3      priority high / medium / low
 *   #name         put into the project whose name starts with "name"
 *   today, tomorrow (danas, sutra) — due date
 *   @2026-12-24   specific due date
 */
export function parseQuickAdd(input: string, projects: Project[]): Parsed {
  const out: Parsed = { title: '' }
  const words: string[] = []

  for (const raw of input.trim().split(/\s+/)) {
    const word = raw.toLowerCase()
    const prio = /^!([1-3])$/.exec(word)
    if (prio) { out.priority = Number(prio[1]) as Priority; continue }

    if (word.startsWith('#') && word.length > 1) {
      const needle = word.slice(1).replace(/[-_]/g, ' ')
      const match = projects.find((p) => !p.archived && p.name.toLowerCase().startsWith(needle))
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
