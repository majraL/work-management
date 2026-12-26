import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const DOC = 'word/document.xml'
const AMOUNT = /\d+(?:\.\d{3})*,\d{2}/
const DATE = /(\d{2})\.(\d{2})\.(\d{4})/

export const els = (node: Element | Document, name: string) => [...node.getElementsByTagNameNS(W, name)]
export const kids = (node: Element, name: string) => [...node.children].filter((c) => c.namespaceURI === W && c.localName === name)
export const attr = (node: Element | undefined, name: string) => node?.getAttributeNS(W, name) ?? null
export const textOf = (node: Element) => els(node, 't').map((t) => t.textContent ?? '').join('')

export const toCents = (s: string) => Math.round(Number(s.replace(/\./g, '').replace(',', '.')) * 100)
export const fromCents = (c: number) => `${Math.floor(c / 100)},${String(c % 100).padStart(2, '0')}`

export interface InvoiceValues {
  /** "22-01-01" */
  reference: string
  issued: Date
  due: Date
  /** First day of the service month. */
  month: Date
  /** Hours; undefined keeps the template's fixed quantity and price. */
  hours?: number
}

const dmy = (d: Date) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`

/** An invoice template: reads and edits only the values, so the Word formatting stays as it is. */
export class InvoiceDocx {
  readonly xml: Document
  readonly styles: Document
  private readonly files: Record<string, Uint8Array>
  private readonly name: string

  constructor(bytes: Uint8Array, name: string) {
    this.name = name
    this.files = unzipSync(bytes)
    const parse = (path: string) => new DOMParser().parseFromString(strFromU8(this.files[path]), 'application/xml')
    this.xml = parse(DOC)
    this.styles = parse('word/styles.xml')
  }

  save(): Uint8Array {
    const body = new XMLSerializer().serializeToString(this.xml).replace(/^<\?xml[^>]*\?>\s*/, '')
    return zipSync({ ...this.files, [DOC]: strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${body}`) })
  }

  // ---- finding things ---------------------------------------------------------
  private line(label: RegExp): Element {
    const p = els(this.xml, 'p').find((x) => label.test(textOf(x)))
    if (!p) throw new Error(`${this.name}: can't find the line ${label.source}`)
    return p
  }
  private get issuedLine() { return this.line(/\d{2}\.\d{2}\.\d{4}\.?\s*\|/) }
  private get dueLine() { return this.line(/^(Datum dospijeća|Due date)/) }
  private get serviceLine() { return this.line(/^(Datum obav|Date of service)/) }
  private get itemCells() {
    const cells = kids(kids(els(this.xml, 'tbl')[0], 'tr')[1], 'tc')
    return { quantity: cells[3], price: cells[4], total: cells[5] }
  }
  /** "Za uplatu EUR: … 2000,00" is a line under the table; "Invoice amount" is its last row. */
  private get totalNode(): Element {
    const line = els(this.xml, 'p').find((p) => /EUR:/.test(textOf(p)) && AMOUNT.test(textOf(p)))
    return line ?? kids(kids(els(this.xml, 'tbl')[0], 'tr').at(-1)!, 'tc').at(-1)!
  }

  // ---- reading ------------------------------------------------------------------
  private date(p: Element, last = false): Date {
    const found = [...textOf(p).matchAll(new RegExp(DATE, 'g'))]
    const m = last ? found.at(-1) : found[0]
    if (!m) throw new Error(`${this.name}: no date in “${textOf(p).trim()}”`)
    return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]))
  }
  get daysToPay() {
    return Math.max(0, Math.round((this.date(this.dueLine).getTime() - this.date(this.issuedLine).getTime()) / 86_400_000))
  }
  /** Month after the one the template was last invoiced for. */
  get nextMonth() {
    const d = this.date(this.serviceLine, true)
    return new Date(d.getFullYear(), d.getMonth() + 1, 1)
  }
  get priceCents() { return toCents(textOf(this.itemCells.price).trim()) }
  get totalCents() { return toCents(AMOUNT.exec(textOf(this.totalNode))![0]) }

  /** Seller and buyer for the payment barcode, taken from the lines of the document. */
  get parties() {
    const lines = els(this.xml, 'p').map((p) => textOf(p).trim())
    const address = (s: string) => {
      const [street, place = ''] = s.split(/,\s*/)
      const zip = /\b\d{5}\b/.exec(place)?.[0] ?? ''
      return { street: street.trim(), city: `${zip} ${place.replace(zip, '').trim()}`.trim() }
    }
    const buyer = lines.findIndex((l, i) => i > 0 && !l && lines[i + 1]) + 1
    return {
      seller: { name: lines[0].split(',')[0], ...address(lines[1]) },
      buyer: { name: lines[buyer], ...address(lines[buyer + 1]) },
      iban: /HR\d{19}/.exec(lines.find((l) => l.startsWith('IBAN')) ?? '')?.[0] ?? '',
    }
  }

  // ---- editing ------------------------------------------------------------------
  /** Replaces the matched text; it takes the formatting of the run where it starts. */
  private replace(node: Element, match: RegExp, value: string) {
    const m = match.exec(textOf(node))
    if (!m) throw new Error(`${this.name}: can't update “${textOf(node).trim()}”`)
    const end = m.index + m[0].length
    let at = 0
    let written = false
    for (const t of els(node, 't')) {
      const s = t.textContent ?? ''
      const from = Math.max(m.index - at, 0)
      const to = Math.min(end - at, s.length)
      if (from < to) {
        t.textContent = s.slice(0, from) + (written ? '' : value) + s.slice(to)
        t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve')
        written = true
      }
      at += s.length
    }
  }

  setReference(reference: string) {
    const number = /(?<=:\s*)[\d-]+/
    this.replace(this.line(/^(Račun|Bill)\s*:/), number, reference)
    this.replace(this.line(/^(Poziv na broj|Reference number)\s*:/), number, reference)
  }

  fill(v: InvoiceValues) {
    this.setReference(v.reference)
    const time = `${String(v.issued.getHours()).padStart(2, '0')}:${String(v.issued.getMinutes()).padStart(2, '0')}`
    this.replace(this.issuedLine, DATE, dmy(v.issued))
    this.replace(this.issuedLine, /\d{2}:\d{2}/, time)
    this.replace(this.dueLine, DATE, dmy(v.due))
    const mm = String(v.month.getMonth() + 1).padStart(2, '0')
    const lastDay = new Date(v.month.getFullYear(), v.month.getMonth() + 1, 0)
    this.replace(this.serviceLine, /\d{2}\.\d{2}(?=\.?\s*-)/, `01.${mm}`)
    this.replace(this.serviceLine, /(?<=-\s*)\d{2}\.\d{2}\.\d{4}/, dmy(lastDay))

    const { quantity, price, total } = this.itemCells
    if (v.hours !== undefined) {
      const amount = fromCents(Math.round(v.hours * this.priceCents))
      this.replace(quantity, /[\d.,]+/, String(v.hours).replace('.', ','))
      this.replace(total, AMOUNT, amount)
      this.replace(this.totalNode, AMOUNT, amount)
    }
    // Never issue a document whose numbers don't add up.
    const units = Number(textOf(quantity).trim().replace(',', '.'))
    const expected = Math.round(units * toCents(textOf(price).trim()))
    if (expected !== toCents(textOf(total).trim()) || expected !== this.totalCents) {
      throw new Error(`${this.name}: quantity × price doesn't match the total. Check the template.`)
    }
  }
}
