import { useState, type ReactNode } from 'react'
import { PROJECT_COLORS } from '../lib/types'

interface Item { id: string; name: string; color: string; archived: boolean }

interface Props<T extends Item> {
  item: T
  /** "project" or "company" — used in the delete confirmation. */
  noun: string
  deleteWarning: string
  onUpdate: (id: string, patch: Partial<T>) => void
  onDelete: (id: string) => void
  onClose: () => void
  children?: ReactNode
}

/** Rename / recolor / archive / delete panel, shared by companies and projects. */
export function ItemSettings<T extends Item>({ item, noun, deleteWarning, onUpdate, onDelete, onClose, children }: Props<T>) {
  const [name, setName] = useState(item.name)
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="rounded-xl border border-line bg-surface p-4 space-y-4">
      <label className="block text-xs text-muted">Name
        <input value={name} onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name !== item.name && onUpdate(item.id, { name: name.trim() } as Partial<T>)}
          className="field mt-1" />
      </label>

      {children}

      <div>
        <span className="text-xs text-muted">Color</span>
        <div className="mt-1 flex flex-wrap gap-2">
          {PROJECT_COLORS.map((c) => (
            <button key={c} type="button" aria-label={`Color ${c}`} onClick={() => onUpdate(item.id, { color: c } as Partial<T>)}
              className={`size-7 rounded-full ring-offset-2 ring-offset-surface ${item.color === c ? 'ring-2 ring-ink' : ''}`}
              style={{ backgroundColor: c }} />
          ))}
          <label className="inline-flex items-center gap-2 text-xs text-muted">
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(item.color) ? item.color : '#6366f1'}
              onChange={(e) => onUpdate(item.id, { color: e.target.value } as Partial<T>)}
              className="size-7 cursor-pointer rounded-full border border-line bg-transparent p-0" aria-label="Custom color" />
            <input defaultValue={item.color} key={item.color} maxLength={7} aria-label="Hex color"
              onBlur={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && e.target.value !== item.color && onUpdate(item.id, { color: e.target.value } as Partial<T>)}
              className="field w-24 py-1 font-mono" />
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost" onClick={() => onUpdate(item.id, { archived: !item.archived } as Partial<T>)}>
          {item.archived ? 'Unarchive' : 'Archive'}
        </button>
        {confirming ? (
          <>
            <span className="text-sm text-red-500">{deleteWarning}</span>
            <button type="button" className="btn-ghost text-red-500" onClick={() => onDelete(item.id)}>Yes, delete {noun}</button>
            <button type="button" className="btn-ghost" onClick={() => setConfirming(false)}>Cancel</button>
          </>
        ) : (
          <button type="button" className="btn-ghost text-red-500" onClick={() => setConfirming(true)}>Delete</button>
        )}
        <button type="button" className="btn-ghost ml-auto" onClick={onClose}>Done</button>
      </div>
    </div>
  )
}
