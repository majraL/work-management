/** Companies that get a "+ Invoice" button. Prices, bank details and addresses live in the docx templates, not here. */
export interface InvoiceProfile {
  template: string
  /** File name part after the number, e.g. 20_RAČUN_EPEPE_Studeni.pdf */
  fileLabel: string
  months: readonly string[]
  /** Ask for hours; otherwise the template's fixed price is used. */
  hourly: boolean
  /** Add the HUB3 payment barcode (Croatian payers). */
  hub3: boolean
}

const HR = ['Siječanj', 'Veljača', 'Ožujak', 'Travanj', 'Svibanj', 'Lipanj', 'Srpanj', 'Kolovoz', 'Rujan', 'Listopad', 'Studeni', 'Prosinac'] as const
const EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const

const PROFILES: Record<string, InvoiceProfile> = {
  epepe: { template: 'EPEPE_TEMPLATE.docx', fileLabel: 'RAČUN_EPEPE', months: HR, hourly: false, hub3: true },
  netiva: { template: 'Netiva_TEMPLATE.docx', fileLabel: 'INVOICE_Netiva', months: EN, hourly: true, hub3: false },
}

export const invoiceProfile = (companyName: string): InvoiceProfile | undefined =>
  PROFILES[companyName.trim().toLowerCase()]
