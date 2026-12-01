import { PRIORITIES, type Company, type Project, type Task } from './types'

/** The message handed to Claude for a task. */
export function delegatePrompt(task: Task, project?: Project, company?: Company): string {
  const prio = PRIORITIES.find((p) => p.value === task.priority)
  const details = [
    company && `Firma: ${company.name}`,
    project && `Projekt: ${project.name}`,
    `Zadatak: ${task.title}`,
    task.priority !== 4 && prio && `Prioritet: ${prio.label}`,
    task.due_date && `Rok: ${task.due_date.split('-').reverse().join('.')}`,
    task.notes.trim() && `Bilješke:\n${task.notes.trim()}`,
  ].filter(Boolean)
  return [
    'Zadatak iz Work Management appa',
    ...details,
    '',
    'Napravi ovaj zadatak. Ako ti nešto treba (pristup, datoteke, pojašnjenje), pitaj me.',
  ].join('\n')
}

/**
 * Copy the prompt and open Claude: the company's Claude Project when linked
 * (paste the copied task there), otherwise a new chat with the task filled in.
 * Must run inside the click handler so the browser allows the new tab.
 */
export function openInClaude(prompt: string, company?: Company): { copied: Promise<boolean>; prefilled: boolean } {
  const copied = navigator.clipboard?.writeText(prompt).then(() => true, () => false) ?? Promise.resolve(false)
  const url = company?.claude_project_url || `https://claude.ai/new?q=${encodeURIComponent(prompt)}`
  window.open(url, '_blank', 'noopener')
  return { copied, prefilled: !company?.claude_project_url }
}
