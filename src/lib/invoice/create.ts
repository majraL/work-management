import { paymentCodePng } from './codes'
import { InvoiceDocx } from './docx'
import { listInvoices, listTemplates, writeFile, type InvoiceFile, type InvoiceFolder } from './folder'
import { renderPdf } from './pdf'
import type { InvoiceProfile } from './profiles'

export const pad = (n: number) => String(n).padStart(2, '0')

/** Numbers restart every year: next is the highest PDF of this year + 1. */
export const nextNumber = (files: InvoiceFile[], year: number) =>
  Math.max(0, ...files.filter((f) => f.year === year).map((f) => f.number)) + 1

/** The first invoice of a year has to be 01 (01-01-01). Returns what is wrong, or null. */
export const firstNumberProblem = (files: InvoiceFile[], year: number, number: number): string | null =>
  number !== 1 && !files.some((f) => f.year === year) ? `The first invoice of ${year} must be 01-01-01.` : null

/** Missing or repeated numbers among this year's invoices. */
export function numberingProblems(files: InvoiceFile[], year: number): string[] {
  const numbers = files.filter((f) => f.year === year).map((f) => f.number)
  const missing = Array.from({ length: Math.max(0, ...numbers) }, (_, i) => i + 1).filter((n) => !numbers.includes(n))
  const twice = [...new Set(numbers.filter((n, i) => numbers.indexOf(n) !== i))]
  return [
    ...(missing.length ? [`Missing in the folder: ${missing.map(pad).join(', ')}`] : []),
    ...(twice.length ? [`Used twice: ${twice.map(pad).join(', ')}`] : []),
  ]
}

export const invoiceFileName = (profile: InvoiceProfile, number: number, month: Date) =>
  `${pad(number)}_${profile.fileLabel}_${profile.months[month.getMonth()]}.pdf`

async function open(handle: FileSystemFileHandle) {
  return new InvoiceDocx(new Uint8Array(await (await handle.getFile()).arrayBuffer()), handle.name)
}

export async function openTemplate(folder: InvoiceFolder, profile: InvoiceProfile): Promise<InvoiceDocx> {
  const handle = (await listTemplates(folder.templates)).find((t) => t.name.toLowerCase() === profile.template.toLowerCase())
  if (!handle) throw new Error(`${profile.template} is not in the TEMPLATES folder.`)
  return open(handle)
}

export interface CreateInput { number: number; month: Date; due: Date; hours?: number }

/**
 * Creates the PDF and moves every template to the new number.
 * Everything is prepared in memory first, so a broken template stops it before any file is touched.
 */
export async function createInvoice(folder: InvoiceFolder, profile: InvoiceProfile, input: CreateInput) {
  const issued = new Date()
  const reference = `${pad(input.number)}-01-01`
  const files = await listInvoices(folder.dir) // fresh: another invoice may have been added meanwhile
  const notFirst = firstNumberProblem(files, issued.getFullYear(), input.number)
  if (notFirst) throw new Error(notFirst)
  const taken = files.find((f) => f.year === issued.getFullYear() && f.number === input.number)
  if (taken) throw new Error(`Number ${pad(input.number)} is already used by ${taken.name}.`)
  const fileName = invoiceFileName(profile, input.number, input.month)
  if (files.some((f) => f.name === fileName)) throw new Error(`${fileName} already exists. Move last year's invoices to their own folder first.`)

  let invoice: InvoiceDocx | undefined
  const templates = await Promise.all((await listTemplates(folder.templates)).map(async (handle) => {
    const docx = await open(handle)
    if (handle.name.toLowerCase() === profile.template.toLowerCase()) {
      docx.fill({ reference, issued, due: input.due, month: input.month, hours: input.hours })
      invoice = docx
    } else {
      docx.setReference(reference)
    }
    return { handle, bytes: docx.save() }
  }))
  if (!invoice) throw new Error(`${profile.template} is not in the TEMPLATES folder.`)
  const content = invoice.content
  const code = { kind: profile.code, png: await paymentCodePng(profile.code, content) }
  const pdf = await renderPdf(content, profile.labels, code, fileName.replace(/\.pdf$/, ''))

  await writeFile(await folder.dir.getFileHandle(fileName, { create: true }), pdf)
  const failed: string[] = []
  for (const t of templates) {
    try { await writeFile(t.handle, t.bytes) } catch { failed.push(t.handle.name) }
  }
  return { fileName, reference, pdf, updated: templates.length - failed.length, failed }
}
