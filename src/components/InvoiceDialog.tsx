import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { isoDate } from '../lib/dates'
import type { createInvoice as Create } from '../lib/invoice/create'
import {
  folderSupported, hasAccess, listInvoices, openFolder, pickFolder, rememberedFolder, type InvoiceFile, type InvoiceFolder,
} from '../lib/invoice/folder'
import type { InvoiceProfile } from '../lib/invoice/profiles'

/** The document code (docx, PDF, barcode) is loaded only when the dialog opens. */
const engine = () => import('../lib/invoice/create')
type Engine = Awaited<ReturnType<typeof engine>>
type Result = Awaited<ReturnType<typeof Create>>
type Step = 'loading' | 'unsupported' | 'pick' | 'allow' | 'ready' | 'done'

const parseDay = (s: string) => { const [y, m, d = 1] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.')

export function InvoiceButton({ profile, company }: { profile: InvoiceProfile; company: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="border border-line bg-surface px-2.5 py-1 text-xs text-muted transition hover:border-accent hover:text-accent">
        + Invoice
      </button>
      {open && <InvoiceDialog profile={profile} company={company} onClose={() => setOpen(false)} />}
    </>
  )
}

function InvoiceDialog({ profile, company, onClose }: { profile: InvoiceProfile; company: string; onClose: () => void }) {
  const [step, setStep] = useState<Step>(folderSupported() ? 'loading' : 'unsupported')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [data, setData] = useState<{ folder: InvoiceFolder; files: InvoiceFile[]; price: number; engine: Engine } | null>(null)
  const [hours, setHours] = useState('')
  const [month, setMonth] = useState('')
  const [due, setDue] = useState('')
  const [number, setNumber] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  const load = useCallback(async (root: FileSystemDirectoryHandle) => {
    const [folder, eng] = await Promise.all([openFolder(root), engine()])
    const [files, template] = await Promise.all([listInvoices(folder.dir), eng.openTemplate(folder, profile)])
    const now = new Date()
    setData({ folder, files, price: template.priceCents, engine: eng })
    setMonth(isoDate(template.nextMonth).slice(0, 7))
    setDue(isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + template.daysToPay)))
    setNumber(String(eng.nextNumber(files, now.getFullYear())))
    setError(null)
    setStep('ready')
  }, [profile])

  useEffect(() => {
    if (!folderSupported()) return
    let live = true
    void (async () => {
      try {
        const dir = await rememberedFolder()
        if (!live) return
        if (!dir) setStep('pick')
        else if (!await hasAccess(dir, false)) setStep('allow')
        else await load(dir)
      } catch (e) {
        if (live) { setError(message(e)); setStep('pick') }
      }
    })()
    return () => { live = false }
  }, [load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, busy])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try { await action() } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  const pick = () => run(async () => { const dir = await pickFolder(); if (dir) await load(dir) })
  const allow = () => run(async () => {
    const dir = await rememberedFolder()
    if (dir && await hasAccess(dir, true)) await load(dir)
  })

  const h = Number(hours.replace(',', '.'))
  const hoursOk = !profile.hourly || (h > 0 && h <= 744 && Math.abs(h * 100 - Math.round(h * 100)) < 1e-6)
  const n = Number(number)
  const valid = Boolean(data && month && due) && due >= isoDate() && Number.isInteger(n) && n > 0 && n < 1000 && hoursOk
  const year = new Date().getFullYear()
  const cents = data ? Math.round((profile.hourly ? h || 0 : 1) * data.price) : 0
  const money = (c: number) => (c / 100).toLocaleString('hr-HR', { style: 'currency', currency: 'EUR' })
  const fileName = data && month && valid ? data.engine.invoiceFileName(profile, n, parseDay(month)) : null
  const sameMonth = data && fileName && data.files.find((f) => f.year === year && f.name.replace(/^\d+/, '') === fileName.replace(/^\d+/, ''))
  const firstProblem = data && n > 0 ? data.engine.firstNumberProblem(data.files, year, n) : null
  const problems = data ? data.engine.numberingProblems(data.files, year) : []

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!data || !valid || busy || firstProblem) return
    void run(async () => {
      const made = await data.engine.createInvoice(data.folder, profile, {
        number: n, month: parseDay(month), due: parseDay(due), hours: profile.hourly ? h : undefined,
      })
      setResult(made)
      setData({ ...data, files: await listInvoices(data.folder.dir) })
      setStep('done')
    })
  }

  function openPdf() {
    if (!result) return
    const url = URL.createObjectURL(new Blob([result.pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }))
    window.open(url, '_blank')
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={`New invoice for ${company}`}>
      <div className="absolute inset-0 bg-black/40" onClick={() => !busy && onClose()} />
      <form onSubmit={submit}
        className="relative max-h-dvh w-full overflow-y-auto sm:max-w-md bg-panel p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-ink">{step === 'done' ? 'Invoice created' : 'New invoice'}</h2>
          <p className="text-sm text-muted">{company}</p>
        </div>

        {step === 'loading' && <p className="text-sm text-muted">Checking your last invoices…</p>}
        {step === 'unsupported' && (
          <p className="text-sm text-ink">Invoices are saved straight into your YR folder, and this browser can't do that. Open the app in Chrome on your Mac.</p>
        )}
        {step === 'pick' && (
          <>
            <p className="text-sm text-ink">Choose the folder “1. RAČUNI” inside YR. You only do this once, and your files stay on this computer.</p>
            <button type="button" className="btn-primary" disabled={busy} onClick={pick}>Choose folder</button>
          </>
        )}
        {step === 'allow' && (
          <>
            <p className="text-sm text-ink">The browser needs your permission to open the invoices folder again.</p>
            <button type="button" className="btn-primary" disabled={busy} onClick={allow}>Allow access</button>
          </>
        )}

        {step === 'ready' && data && (
          <>
            {profile.hourly && (
              <label className="block text-xs text-muted">How many hours did you work?
                <input autoFocus inputMode="decimal" value={hours} placeholder="e.g. 120" onChange={(e) => setHours(e.target.value)} className="field mt-1 min-w-0" />
              </label>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-muted">Month
                <input type="month" required value={month} onChange={(e) => setMonth(e.target.value)} className="field mt-1 min-w-0" />
              </label>
              <label className="text-xs text-muted">Due date
                <input type="date" required min={isoDate()} value={due} onChange={(e) => setDue(e.target.value)} className="field mt-1 min-w-0" />
              </label>
              <label className="text-xs text-muted">Number
                <input inputMode="numeric" required value={number} onChange={(e) => setNumber(e.target.value)} className="field mt-1 min-w-0" />
              </label>
              <p className="self-end pb-2.5 text-xs text-muted">{n !== data.engine.nextNumber(data.files, year) ? 'Changed by hand' : n === 1 ? `First invoice of ${year}: 01-01-01` : 'Next free number'}</p>
            </div>
            <div className="bg-canvas px-3 py-2">
              <p className="text-lg font-semibold text-ink">{money(cents)}</p>
              {profile.hourly && <p className="text-xs text-muted">{h > 0 ? String(h).replace('.', ',') : 0} h × {money(data.price)}</p>}
              {fileName && <p className="mt-1 break-all text-xs text-muted">{fileName}</p>}
            </div>
            {firstProblem && <p role="alert" className="text-sm text-red-600">{firstProblem}</p>}
            {sameMonth && <p className="text-sm text-amber-700">You already have {sameMonth.name} for this month.</p>}
          </>
        )}

        {step === 'done' && result && (
          <div className="space-y-1 text-sm text-ink">
            <p className="break-all font-medium">{result.fileName}</p>
            <p className="text-muted">Saved in your invoices folder. {result.updated} templates now show {result.reference}.</p>
            {result.failed.length > 0 && <p className="text-red-600">Not updated: {result.failed.join(', ')}. Close them in Word and change the number by hand.</p>}
          </div>
        )}

        {(step === 'ready' || step === 'done') && data && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Last invoices</p>
            <ul className="mt-1 divide-y divide-line border-y border-line text-sm text-ink">
              {data.files.slice(0, 5).map((f) => <li key={f.name} className="truncate py-1.5">{f.name.replace(/\.pdf$/i, '')}</li>)}
              {!data.files.length && <li className="py-1.5 text-muted">None yet this year.</li>}
            </ul>
            {problems.map((p) => <p key={p} className="mt-1 text-xs text-amber-700">{p}</p>)}
          </div>
        )}

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <div className="flex items-center justify-end gap-2">
          {step === 'ready' && <button type="button" className="mr-auto text-xs text-muted hover:text-ink" disabled={busy} onClick={pick}>Change folder</button>}
          <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>{step === 'done' ? 'Close' : 'Cancel'}</button>
          {step === 'ready' && <button type="submit" className="btn-primary" disabled={!valid || busy || Boolean(firstProblem)}>{busy ? 'Creating…' : 'Create invoice'}</button>}
          {step === 'done' && <button type="button" className="btn-primary" onClick={openPdf}>Open PDF</button>}
        </div>
      </form>
    </div>
  )
}
