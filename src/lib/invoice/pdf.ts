import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import { attr, els, kids, textOf, type InvoiceDocx } from './docx'

/** Carlito metrics (same widths as Calibri). */
const LINE = 1.2207
const DESCENT = 0.269
const TW = 1 / 20 // twips → points

interface Piece { text: string; font: PDFFont; size: number; color: string; underline: boolean }
interface Box { left: number; right: number }

const num = (v: string | null | undefined, fallback: number) => (v === null || v === undefined ? fallback : Number(v))
const hex = (c: string) => rgb(...([0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as [number, number, number]))
const widthOf = (p: Piece) => p.font.widthOfTextAtSize(p.text, p.size)

/** Draws the invoice document as a one-page PDF: paragraphs, one table and an optional barcode. */
export async function renderPdf(docx: InvoiceDocx, title: string, barcode?: Uint8Array): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(title)
  const [regular, bold] = await Promise.all(['Regular', 'Bold'].map(async (w) => {
    const res = await fetch(`${import.meta.env.BASE_URL}fonts/Carlito-${w}.ttf`)
    if (!res.ok) throw new Error("Couldn't load the invoice font. Check your connection and try again.")
    return pdf.embedFont(await res.arrayBuffer())
  }))

  const body = els(docx.xml, 'body')[0]
  const sect = kids(body, 'sectPr')[0]
  const size = kids(sect, 'pgSz')[0]
  const margin = kids(sect, 'pgMar')[0]
  const W = num(attr(size, 'w'), 11906) * TW
  const H = num(attr(size, 'h'), 16838) * TW
  const page: PDFPage = pdf.addPage([W, H])
  const area: Box = { left: num(attr(margin, 'left'), 1440) * TW, right: W - num(attr(margin, 'right'), 1440) * TW }

  // Defaults: docDefaults, then the default paragraph style.
  const normal = els(docx.styles, 'style').find((s) => attr(s, 'type') === 'paragraph' && attr(s, 'default') === '1')
  const defaults = [els(docx.styles, 'docDefaults')[0], normal].filter((x): x is Element => Boolean(x))
  const fallback = (tag: string, name: string, otherwise: number) => defaults.reduce((v, d) => {
    const found = els(d, tag).map((e) => attr(e, name)).find((a) => a !== null)
    return num(found, v)
  }, otherwise)
  const base = { size: fallback('sz', 'val', 22), after: fallback('spacing', 'after', 0), line: fallback('spacing', 'line', 240) }

  const pieces = (p: Element): Piece[] => els(p, 'r').flatMap((r) => {
    const rp = kids(r, 'rPr')[0]
    const get = (n: string) => (rp ? kids(rp, n)[0] : undefined)
    const text = [...r.children].map((c) => (c.localName === 't' ? c.textContent ?? '' : c.localName === 'tab' ? ' ' : '')).join('')
    if (!text) return []
    const color = attr(get('color'), 'val')
    return [{
      text,
      font: get('b') && attr(get('b'), 'val') !== '0' ? bold : regular,
      size: num(attr(get('sz'), 'val'), base.size) / 2,
      color: color && color !== 'auto' ? color : '000000',
      underline: attr(get('rStyle'), 'val') === 'Hyperlink' || Boolean(get('u') && attr(get('u'), 'val') !== 'none'),
    }]
  })

  const draw = (line: Piece[], x: number, baseline: number) => {
    for (const p of line) {
      const w = widthOf(p)
      page.drawText(p.text, { x, y: H - baseline, size: p.size, font: p.font, color: hex(p.color) })
      if (p.underline && p.text.trim()) {
        page.drawLine({ start: { x, y: H - baseline - 1.4 }, end: { x: x + w, y: H - baseline - 1.4 }, thickness: 0.6, color: hex(p.color) })
      }
      x += w
    }
  }

  /** Lays out one paragraph from `y` down and returns the new y. `paint: false` only measures. */
  const paragraph = (p: Element, box: Box, y: number, table = false, paint = true): number => {
    const pp = kids(p, 'pPr')[0]
    const get = (n: string) => (pp ? kids(pp, n)[0] : undefined)
    const spacing = get('spacing')
    const ind = get('ind')
    const align = attr(get('jc'), 'val')
    const factor = num(attr(spacing, 'line'), table ? 240 : base.line) / 240
    const left = box.left + num(attr(ind, 'left'), 0) * TW
    const right = box.right - num(attr(ind, 'right'), 0) * TW
    const first = (num(attr(ind, 'firstLine'), 0) - num(attr(ind, 'hanging'), 0)) * TW

    const words = pieces(p).flatMap((piece) => (piece.text.match(/\s+|\S+/g) ?? []).map((text) => ({ ...piece, text })))
    y += num(attr(spacing, 'before'), 0) * TW

    // "Za uplatu EUR:      2000,00": the template spaces this out by hand, so set both ends exactly.
    const total = /^\s*(\S.*:)\s{3,}(\d[\d.]*,\d{2})\s*$/.exec(textOf(p))
    if (total) {
      const style = words.find((w) => w.text.trim())!
      const [label, amount] = [total[1], total[2]].map((text) => ({ ...style, text }))
      const h = style.size * LINE * factor
      const baseline = y + h - DESCENT * style.size
      if (paint) {
        draw([label], box.left + (tableEdge - box.left) * 0.52 - widthOf(label), baseline)
        draw([amount], tableEdge - 0.3 - widthOf(amount), baseline)
      }
      return y + h + num(attr(spacing, 'after'), base.after) * TW
    }

    const lines: Piece[][] = [[]]
    let used = 0
    for (const w of words) {
      const width = widthOf(w)
      const room = right - left - (lines.length === 1 ? first : 0)
      if (w.text.trim() && used + width > room && lines.at(-1)!.some((x) => x.text.trim())) { lines.push([]); used = 0 }
      if (!w.text.trim() && !lines.at(-1)!.length && lines.length > 1) continue
      lines.at(-1)!.push(w)
      used += width
    }
    const mark = num(attr(els(p, 'sz')[0], 'val'), base.size) / 2
    lines.forEach((line, i) => {
      while (line.length && !line.at(-1)!.text.trim()) line.pop()
      const tallest = Math.max(...line.map((w) => w.size), line.length ? 0 : mark)
      const h = tallest * LINE * factor
      const width = line.reduce((n, w) => n + widthOf(w), 0)
      const x = align === 'right' || align === 'end' ? right - width
        : align === 'center' ? left + (right - left - width) / 2
          : left + (i === 0 ? first : 0)
      if (paint) draw(line, x, y + h - DESCENT * tallest)
      y += h
    })
    return y + num(attr(spacing, 'after'), table ? 0 : base.after) * TW
  }

  let tableEdge = area.right
  const drawTable = (tbl: Element, top: number): number => {
    const tp = kids(tbl, 'tblPr')[0]
    const grid = els(kids(tbl, 'tblGrid')[0], 'gridCol').map((c) => num(attr(c, 'w'), 0) * TW)
    const x0 = area.left + num(attr(kids(tp, 'tblInd')[0], 'w'), 0) * TW
    tableEdge = x0 + grid.reduce((a, b) => a + b, 0)
    // Cell margins: the table's own, else those of its style chain, else Word's 0.075".
    const byId = (id: string | null) => els(docx.styles, 'style').find((s) => attr(s, 'styleId') === id)
    const chain: Element[] = [tp]
    for (let s = byId(attr(kids(tp, 'tblStyle')[0], 'val')); s && chain.length < 9; s = byId(attr(kids(s, 'basedOn')[0], 'val'))) chain.push(s)
    const pad = (side: string) => {
      for (const c of chain) {
        const cell = els(c, 'tblCellMar')[0]
        const v = cell && attr(kids(cell, side)[0], 'w')
        if (v) return Number(v) * TW
      }
      return 108 * TW
    }
    const [padL, padR] = [pad('left'), pad('right')]

    let y = top
    for (const tr of kids(tbl, 'tr')) {
      let col = 0
      let x = x0
      const cells = kids(tr, 'tc').map((tc) => {
        const cp = kids(tc, 'tcPr')[0]
        const span = num(attr(kids(cp, 'gridSpan')[0], 'val'), 1)
        const w = grid.slice(col, col + span).reduce((a, b) => a + b, 0)
        const cell = { tc, cp, x, w, box: { left: x + padL, right: x + w - padR } }
        col += span
        x += w
        return cell
      })
      const flow = (tc: Element, box: Box, paint: boolean) => kids(tc, 'p').reduce((at, p) => paragraph(p, box, at, true, paint), y)
      const height = Math.max(num(attr(els(tr, 'trHeight')[0], 'val'), 0) * TW, ...cells.map((c) => flow(c.tc, c.box, false) - y))
      for (const { tc, cp, x: cx, w, box } of cells) {
        const fill = attr(kids(cp, 'shd')[0], 'fill')
        if (fill && fill !== 'auto') page.drawRectangle({ x: cx, y: H - y - height, width: w + 0.2, height, color: hex(fill) })
        flow(tc, box, true)
        const borders = kids(cp, 'tcBorders')[0]
        for (const side of ['top', 'bottom']) {
          const b = borders && kids(borders, side)[0]
          if (!b || attr(b, 'val') !== 'single') continue
          const at = H - y - (side === 'bottom' ? height : 0)
          page.drawLine({ start: { x: cx, y: at }, end: { x: cx + w, y: at }, thickness: num(attr(b, 'sz'), 4) / 8 })
        }
      }
      y += height
    }
    return y
  }

  let y = num(attr(margin, 'top'), 1440) * TW
  let signature = y
  for (const el of body.children) {
    if (el.localName === 'tbl') y = drawTable(el, y)
    else if (el.localName === 'p') {
      if (/^(Dokument izdao|Document issued)/.test(textOf(el))) signature = y
      y = paragraph(el, area, y)
    }
  }
  if (barcode) {
    // Left of the signature, at the HUB3 width of 58 mm.
    const image = await pdf.embedPng(barcode)
    const width = 58 * (72 / 25.4)
    const height = width * (image.height / image.width)
    page.drawImage(image, { x: area.left, y: H - signature - height, width, height })
    y = Math.max(y, signature + height)
  }
  if (y > H - 20) throw new Error('The invoice no longer fits on one page. Shorten the template.')
  return pdf.save()
}
