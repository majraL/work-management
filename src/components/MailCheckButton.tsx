import type { Company, Task } from '../lib/types'

/** ✉ button for a company whose mailbox is turned into tasks: last check time, open tasks from mail, opens the scheduled task (Run now). */
export function MailCheckButton({ company, tasks, projectIds }: {
  company: Company; tasks: Task[]; projectIds: Set<string>
}) {
  if (!company.mail_check_url) return null
  const fromMail = tasks.filter((t) => !t.done && t.source === 'email' && t.project_id && projectIds.has(t.project_id)).length
  const checked = company.mail_checked_at ? checkedLabel(company.mail_checked_at) : null
  return (
    <a href={company.mail_check_url} target="_blank" rel="noopener noreferrer"
      title={`Check mail now: opens the scheduled task, then press Run now${checked ? ` · last check ${checked}` : ''}`}
      aria-label="Check mail now"
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-muted transition hover:border-accent hover:text-accent">
      <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
        <rect x="2.5" y="4.5" width="15" height="11" rx="2" />
        <path d="m3 5.5 7 5.5 7-5.5" strokeLinecap="round" />
      </svg>
      {checked ?? 'Check'}
      {fromMail > 0 && <span className="rounded-full bg-accent px-1.5 text-[0.6875rem] font-semibold text-white">{fromMail}</span>}
    </a>
  )
}

function checkedLabel(iso: string): string {
  const d = new Date(iso)
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  const sameDay = d.toDateString() === new Date().toDateString()
  return sameDay ? time : `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ${time}`
}
