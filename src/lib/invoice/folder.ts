/**
 * The invoices folder on this computer ("1. RAČUNI"), through the browser's File System Access API.
 * You pick it once; the browser remembers it (IndexedDB) and nothing is uploaded.
 */
type Permission = { mode: 'readwrite' }
type DirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (p: Permission) => Promise<PermissionState>
  requestPermission?: (p: Permission) => Promise<PermissionState>
}
type PickerWindow = Window & {
  showDirectoryPicker?: (o: { id: string; mode: 'readwrite' }) => Promise<DirHandle>
}

export interface InvoiceFolder { dir: FileSystemDirectoryHandle; templates: FileSystemDirectoryHandle }
export interface InvoiceFile { number: number; name: string; year: number }

export const folderSupported = () => typeof (window as PickerWindow).showDirectoryPicker === 'function'

// ---- remembered handle ------------------------------------------------------
function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('wm-invoices', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('handles')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('handles', mode)
      const req = run(tx.objectStore('handles'))
      tx.oncomplete = () => { db.close(); resolve(req.result) }
      tx.onerror = () => { db.close(); reject(tx.error) }
    }
  })
}

export const rememberedFolder = () => store<DirHandle | undefined>('readonly', (s) => s.get('dir'))

export async function hasAccess(dir: DirHandle, ask: boolean): Promise<boolean> {
  if (!dir.queryPermission || !dir.requestPermission) return true
  if (await dir.queryPermission({ mode: 'readwrite' }) === 'granted') return true
  return ask && await dir.requestPermission({ mode: 'readwrite' }) === 'granted'
}

/** Opens the folder picker. Resolves to null when cancelled. */
export async function pickFolder(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const dir = await (window as PickerWindow).showDirectoryPicker!({ id: 'invoices', mode: 'readwrite' })
    await openFolder(dir) // throws when it isn't the invoices folder
    await store('readwrite', (s) => s.put(dir, 'dir'))
    return dir
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return null
    throw e
  }
}

// ---- contents ---------------------------------------------------------------
async function subfolders(dir: FileSystemDirectoryHandle) {
  const out: FileSystemDirectoryHandle[] = []
  for await (const h of dir.values()) if (h.kind === 'directory') out.push(h as FileSystemDirectoryHandle)
  return out
}

/** Accepts the invoices folder itself or its parent (YR). */
export async function openFolder(root: FileSystemDirectoryHandle): Promise<InvoiceFolder> {
  const children = await subfolders(root)
  for (const [dir, subs] of [[root, children] as const, ...children.map((c) => [c, null] as const)]) {
    const templates = (subs ?? await subfolders(dir)).find((s) => /templates$/i.test(s.name))
    if (templates) return { dir, templates }
  }
  throw new Error('No TEMPLATES folder in there. Pick “1. RAČUNI” inside YR.')
}

/**
 * The year an invoice was made. The date inside the PDF counts, because copying, moving or syncing a file
 * can give last year's invoice a new file date, and numbering would then not restart at 01.
 */
async function invoiceYear(file: File): Promise<number> {
  const fileYear = new Date(file.lastModified).getFullYear()
  if (fileYear < new Date().getFullYear()) return fileYear
  try {
    const { PDFDocument } = await import('pdf-lib')
    const made = (await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false, ignoreEncryption: true })).getCreationDate()
    return made ? Math.min(fileYear, made.getFullYear()) : fileYear
  } catch {
    return fileYear // unreadable PDF: the file date is all there is
  }
}

/** Numbered PDFs (20_RAČUN_EPEPE_Studeni.pdf), newest number first. Archived years live in subfolders, so they are skipped. */
export async function listInvoices(dir: FileSystemDirectoryHandle): Promise<InvoiceFile[]> {
  const out: InvoiceFile[] = []
  for await (const h of dir.values()) {
    const m = h.kind === 'file' && /^(\d{1,3})_.+\.pdf$/i.exec(h.name)
    if (!m) continue
    const file = await (h as FileSystemFileHandle).getFile()
    out.push({ number: Number(m[1]), name: h.name.normalize('NFC'), year: await invoiceYear(file) })
  }
  return out.sort((a, b) => b.year - a.year || b.number - a.number)
}

export async function listTemplates(dir: FileSystemDirectoryHandle): Promise<FileSystemFileHandle[]> {
  const out: FileSystemFileHandle[] = []
  for await (const h of dir.values()) {
    if (h.kind === 'file' && /_TEMPLATE\.docx$/i.test(h.name) && !h.name.startsWith('~$')) out.push(h as FileSystemFileHandle)
  }
  return out
}

export async function writeFile(handle: FileSystemFileHandle, bytes: Uint8Array) {
  const w = await handle.createWritable()
  await w.write(bytes as Uint8Array<ArrayBuffer>)
  await w.close() // the old content is replaced only here, in one go
}
