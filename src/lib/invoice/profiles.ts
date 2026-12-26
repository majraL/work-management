import type { PaymentCode } from './codes'

/** Fixed words printed on the invoice. Everything else comes from the docx template. */
export interface InvoiceLabels {
  invoice: string; buyer: string; details: string
  place: string; service: string; due: string
  columns: readonly [string, string, string, string, string, string]
  total: string; payment: string; reference: string; scan: string; issuedBy: string
}

/** Companies that get a "+ Invoice" button. Prices, bank details and addresses live in the docx templates, not here. */
export interface InvoiceProfile {
  template: string
  /** File name part after the number, e.g. 20_RAČUN_EPEPE_Studeni.pdf */
  fileLabel: string
  months: readonly string[]
  /** Ask for hours; otherwise the template's fixed price is used. */
  hourly: boolean
  /** hub3 for Croatian payers, epc (SEPA QR) for everyone else. */
  code: PaymentCode
  labels: InvoiceLabels
}

const HR: Pick<InvoiceProfile, 'months' | 'labels'> = {
  months: ['Siječanj', 'Veljača', 'Ožujak', 'Travanj', 'Svibanj', 'Lipanj', 'Srpanj', 'Kolovoz', 'Rujan', 'Listopad', 'Studeni', 'Prosinac'],
  labels: {
    invoice: 'Račun', buyer: 'Kupac', details: 'Detalji',
    place: 'Mjesto i vrijeme:', service: 'Obavljena usluga:', due: 'Datum dospijeća:',
    columns: ['Poz.', 'Vrsta usluge', 'JM', 'Količina', 'Cijena', 'Iznos stavke'],
    total: 'Za uplatu EUR', payment: 'Plaćanje: transakcijski račun', reference: 'Poziv na broj',
    scan: 'Skenirajte za uplatu', issuedBy: 'Dokument izdao',
  },
}
const EN: Pick<InvoiceProfile, 'months' | 'labels'> = {
  months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  labels: {
    invoice: 'Invoice', buyer: 'Bill to', details: 'Details',
    place: 'Place and time:', service: 'Date of service:', due: 'Due date:',
    columns: ['Pos.', 'Type of service', 'Unit', 'Quantity', 'Price', 'Item amount'],
    total: 'Invoice amount EUR', payment: 'Payment: transaction account', reference: 'Reference number',
    scan: 'Scan to pay', issuedBy: 'Document issued by',
  },
}

const PROFILES: Record<string, InvoiceProfile> = {
  epepe: { ...HR, template: 'EPEPE_TEMPLATE.docx', fileLabel: 'RAČUN_EPEPE', hourly: false, code: 'hub3' },
  netiva: { ...EN, template: 'Netiva_TEMPLATE.docx', fileLabel: 'INVOICE_Netiva', hourly: true, code: 'epc' },
}

export const invoiceProfile = (companyName: string): InvoiceProfile | undefined =>
  PROFILES[companyName.trim().toLowerCase()]
