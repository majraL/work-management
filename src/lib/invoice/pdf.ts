import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, setCharacterSpacing, type PDFFont } from 'pdf-lib'
import type { PaymentCode } from './codes'
import { withThousands, type InvoiceContent } from './docx'
import type { InvoiceLabels } from './profiles'

/**
 * The Yellow Raincoat invoice. Measured in CSS px on an A4 sheet of 794 × 1123,
 * the same numbers as in the "Invoice redesign" canvas.
 */
const W = 794
const H = 1123
const PT = 595.28 / W
const LEFT = 72
const RIGHT = W - 72
const BOTTOM = H - 64

const INK = rgb(0x18 / 255, 0x18 / 255, 0x1b / 255)
const GREY = rgb(0x55 / 255, 0x55 / 255, 0x5d / 255)
const LINE = rgb(0xc9 / 255, 0xc9 / 255, 0xd0 / 255)
const YELLOW = rgb(0xff / 255, 0xee / 255, 0x8c / 255) // pastel yellow, the main brand color

type Weight = 'Regular' | 'Medium' | 'SemiBold' | 'Bold'
interface Style { weight?: Weight; size?: number; line?: number; color?: typeof INK; align?: 'left' | 'right'; spacing?: number }

export async function renderPdf(
  c: InvoiceContent, t: InvoiceLabels, code: { kind: PaymentCode; png: Uint8Array }, title: string,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(title)
  pdf.setAuthor(c.seller.name)
  const load = async (weight: Weight): Promise<PDFFont> => {
    const res = await fetch(`${import.meta.env.BASE_URL}fonts/Inter-${weight}.ttf`)
    if (!res.ok) throw new Error("Couldn't load the invoice font. Check your connection and try again.")
    return pdf.embedFont(await res.arrayBuffer())
  }
  const [Regular, Medium, SemiBold, Bold] = await Promise.all([load('Regular'), load('Medium'), load('SemiBold'), load('Bold')])
  const fonts: Record<Weight, PDFFont> = { Regular, Medium, SemiBold, Bold }
  const page = pdf.addPage([595.28, 841.89])

  const widthOf = (s: string, { weight = 'Regular', size = 13, spacing = 0 }: Style = {}) =>
    fonts[weight].widthOfTextAtSize(s, size) + spacing * s.length

  /** One line of text in a box that starts at `y`; returns the y under it. */
  const text = (s: string, x: number, y: number, style: Style = {}) => {
    const { weight = 'Regular', size = 13, line = 20, color = INK, align = 'left', spacing = 0 } = style
    const left = align === 'right' ? x - widthOf(s, style) : x
    // Inter: ascent 0.969, descent 0.242, centred in the line box like CSS does.
    const baseline = y + line / 2 + (0.969 - 0.242) / 2 * size
    page.pushOperators(setCharacterSpacing(spacing * PT))
    page.drawText(s, { x: left * PT, y: (H - baseline) * PT, size: size * PT, font: fonts[weight], color })
    return y + line
  }
  const rule = (y: number, height: number, color = LINE) =>
    page.drawRectangle({ x: LEFT * PT, y: (H - y - height) * PT, width: (RIGHT - LEFT) * PT, height: height * PT, color })
  const yellow = (x: number, y: number, width: number, height: number) =>
    page.drawRectangle({ x: x * PT, y: (H - y - height) * PT, width: width * PT, height: height * PT, color: YELLOW })
  const wrap = (s: string, width: number, style: Style = {}) => {
    const lines: string[] = []
    for (const word of s.split(/\s+/)) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word
      if (lines.length && widthOf(longer, style) <= width) lines[lines.length - 1] = longer
      else lines.push(word)
    }
    return lines
  }

  // ---- seller, and the invoice number on yellow -------------------------------
  let y = text(c.seller.name, LEFT, 64, { weight: 'Bold', size: 20, line: 26, spacing: -0.3 })
  y = text(c.seller.tagline, LEFT, y, { color: GREY }) + 14
  for (const l of [c.seller.address, ...c.seller.contact]) y = text(l, LEFT, y)

  const big: Style = { weight: 'Bold', size: 24, line: 30, spacing: -0.4, align: 'right' }
  const badge = Math.max(widthOf(c.reference, big), widthOf(t.invoice, { weight: 'Medium' })) + 40
  yellow(RIGHT - badge, 64, badge, 80)
  text(c.reference, RIGHT - 20, text(t.invoice, RIGHT - 20, 78, { weight: 'Medium', align: 'right' }), big)

  // ---- buyer and details --------------------------------------------------------
  const top = y + 52
  const details = RIGHT - 344
  let buyerEnd = text(t.buyer, LEFT, top, { weight: 'SemiBold' }) + 4
  for (const l of c.buyer.lines) {
    for (const part of wrap(l, details - LEFT - 24)) buyerEnd = text(part, LEFT, buyerEnd)
  }
  let detailsEnd = text(t.details, details, top, { weight: 'SemiBold' }) + 4
  for (const [label, value, strong] of [[t.place, c.placeAndTime], [t.service, c.service], [t.due, c.due, true]] as const) {
    text(label, details, detailsEnd, strong ? { weight: 'Bold' } : { color: GREY })
    detailsEnd = text(value, RIGHT, detailsEnd, { align: 'right', weight: strong ? 'Bold' : 'Regular' })
  }

  // ---- table, with the total as its last row on yellow ------------------------------
  const width = RIGHT - LEFT
  const at = (share: number) => LEFT + width * share
  const columns: { x: number; align: 'left' | 'right' }[] = [
    { x: LEFT, align: 'left' }, { x: at(0.07), align: 'left' }, { x: at(0.46), align: 'left' },
    { x: at(0.68), align: 'right' }, { x: at(0.83), align: 'right' }, { x: RIGHT - 16, align: 'right' },
  ]
  y = Math.max(buyerEnd, detailsEnd) + 44
  rule(y, 2, INK)
  t.columns.forEach((label, i) => text(label, columns[i].x, y + 14, { weight: 'SemiBold', align: columns[i].align }))
  y += 46
  rule(y, 1)
  y += 17
  const service = wrap(c.item[1], at(0.46) - at(0.07) - 16)
  c.item.forEach((value, i) => { if (i !== 1) text(value, columns[i].x, y, { align: columns[i].align }) })
  for (const l of service) y = text(l, columns[1].x, y)
  y += 16
  rule(y, 1)
  y += 1
  const strong: Style = { weight: 'Bold', size: 16, line: 22 }
  const total = withThousands(c.totalCents)
  const box = widthOf(t.total, strong) + 48 + widthOf(total, strong) + 32
  yellow(RIGHT - box, y, box, 46)
  text(t.total, RIGHT - box + 16, y + 12, strong)
  text(total, RIGHT - 16, y + 12, { ...strong, align: 'right' })
  const tableEnd = y + 46

  // ---- from the bottom up: notes and signature, then payment ------------------------
  const small: Style = { size: 12, line: 17, color: GREY }
  const notes = c.notes.map((n) => wrap(n, 440, small))
  const notesHeight = notes.reduce((h, n) => h + n.length * 17, 0) + (notes.length - 1) * 6
  let n = BOTTOM - notesHeight
  const footer = n - 21
  for (const lines of notes) {
    for (const l of lines) n = text(l, LEFT, n, small)
    n += 6
  }
  text(t.issuedBy, RIGHT, BOTTOM - 40, { size: 12, color: GREY, align: 'right' })
  text(c.issuer, RIGHT, BOTTOM - 20, { weight: 'SemiBold', align: 'right' })
  rule(footer, 1)

  const paymentEnd = footer - 28
  let p = text(t.payment, LEFT, paymentEnd - 104, { weight: 'SemiBold' }) + 4
  for (const l of [`IBAN: ${c.seller.iban}`, `${t.reference}: ${c.reference}`, c.seller.bank, `SWIFT: ${c.seller.bic}`]) p = text(l, LEFT, p)

  const image = await pdf.embedPng(code.png)
  // HUB3 is 58 mm wide; a SEPA QR code should be at least 20 mm, here 26 mm.
  const codeWidth = code.kind === 'hub3' ? 219 : 98
  const codeHeight = codeWidth * (image.height / image.width)
  page.drawImage(image, {
    x: (RIGHT - codeWidth) * PT, y: (H - paymentEnd) * PT, width: codeWidth * PT, height: codeHeight * PT,
  })
  const scan = paymentEnd - codeHeight - 30
  text(t.scan, RIGHT, scan, { weight: 'SemiBold', align: 'right' })

  if (tableEnd > Math.min(scan, paymentEnd - 104) - 20) throw new Error('The invoice no longer fits on one page. Shorten the template.')
  return pdf.save()
}
