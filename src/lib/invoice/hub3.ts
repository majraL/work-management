import { pdf417, type RenderOptions } from 'bwip-js/browser'
import type { InvoiceDocx } from './docx'

function validIban(iban: string) {
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55))
  return /^HR\d{19}$/.test(iban) && BigInt(digits) % 97n === 1n
}

/** HUB3 text: the Croatian payment slip that banking apps read ("Slikaj i plati"). Field lengths are set by the standard. */
export function hub3Text(docx: InvoiceDocx, reference: string): string {
  const { seller, buyer, iban } = docx.parties
  if (!validIban(iban)) throw new Error('The IBAN in the template is not valid, so no barcode was made.')
  return [
    'HRVHUB30', 'EUR', String(docx.totalCents).padStart(15, '0'),
    buyer.name.slice(0, 30), buyer.street.slice(0, 27), buyer.city.slice(0, 27),
    seller.name.slice(0, 25), seller.street.slice(0, 25), seller.city.slice(0, 27),
    iban, 'HR00', reference, '', `Račun ${reference}`, '',
  ].join('\n')
}

export async function hub3Png(text: string): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  const options: RenderOptions & { columns: number; eclevel: number; rowmult: number } =
    { bcid: 'pdf417', text, columns: 9, eclevel: 4, rowmult: 3, scale: 4 }
  pdf417(canvas, options)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
  if (!blob) throw new Error("Couldn't draw the barcode.")
  return new Uint8Array(await blob.arrayBuffer())
}
