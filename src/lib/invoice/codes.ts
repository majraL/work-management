import { pdf417, qrcode, type RenderOptions } from 'bwip-js/browser'
import type { InvoiceContent } from './docx'

export type PaymentCode = 'hub3' | 'epc'

function validIban(iban: string) {
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55))
  return /^HR\d{19}$/.test(iban) && BigInt(digits) % 97n === 1n
}

/** HUB3: the Croatian payment slip that Croatian banking apps read ("Slikaj i plati"). Field lengths are set by the standard. */
function hub3Text({ seller, buyer, totalCents, reference }: InvoiceContent): string {
  return [
    'HRVHUB30', 'EUR', String(totalCents).padStart(15, '0'),
    buyer.name.slice(0, 30), buyer.street.slice(0, 27), buyer.city.slice(0, 27),
    seller.name.slice(0, 25), seller.street.slice(0, 25), seller.city.slice(0, 27),
    seller.iban, 'HR00', reference, '', `Račun ${reference}`, '',
  ].join('\n')
}

/** EPC069-12 v002: the European QR code for a SEPA transfer in euros. Works with any SEPA IBAN (a Swiss QR-bill would need a Swiss one). */
function epcText({ seller, totalCents, reference }: InvoiceContent): string {
  return [
    'BCD', '002', '1', 'SCT', seller.bic, seller.name.slice(0, 70), seller.iban,
    `EUR${(totalCents / 100).toFixed(2)}`, '', '', `Invoice ${reference}`,
  ].join('\n')
}

/** The payment code as a PNG. */
export async function paymentCodePng(kind: PaymentCode, content: InvoiceContent): Promise<Uint8Array> {
  if (!validIban(content.seller.iban)) throw new Error('The IBAN in the template is not valid, so no payment code was made.')
  const canvas = document.createElement('canvas')
  if (kind === 'hub3') {
    const options: RenderOptions & { columns: number; eclevel: number; rowmult: number } =
      { bcid: 'pdf417', text: hub3Text(content), columns: 9, eclevel: 4, rowmult: 3, scale: 4 }
    pdf417(canvas, options)
  } else {
    const options: RenderOptions & { eclevel: string } = { bcid: 'qrcode', text: epcText(content), eclevel: 'M', scale: 8 }
    qrcode(canvas, options)
  }
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
  if (!blob) throw new Error("Couldn't draw the payment code.")
  return new Uint8Array(await blob.arrayBuffer())
}
