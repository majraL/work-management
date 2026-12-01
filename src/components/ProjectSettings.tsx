import { useState } from 'react'
import { PROJECT_COLORS, type Project } from '../lib/types'

interface Props {
  project: Project
  onUpdate: (id: string, patch: Partial<Project>) => void
  onDelete: (id: string) => void
  onClose: () => void
}

export function ProjectSettings({ project, onUpdate, onDelete, onClose }: Props) {
  const [name, setName] = useState(project.name)
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="rounded-xl border border-line bg-surface p-4 space-y-4">
      <label className="block text-xs text-muted">Name
        <input value={name} onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name !== project.name && onUpdate(project.id, { name: name.trim() })}
          className="field mt-1" />
      </label>

      <div>
        <span className="text-xs text-muted">Color</span>
        <div className="mt-1 flex flex-wrap gap-2">
          {PROJECT_COLORS.map((c) => (
            <button key={c} type="button" aria-label={`Color ${c}`} onClick={() => onUpdate(project.id, { color: c })}
              className={`size-7 rounded-full ring-offset-2 ring-offset-surface ${project.color === c ? 'ring-2 ring-ink' : ''}`}
              style={{ backgroundColor: c }} />
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost" onClick={() => onUpdate(project.id, { archived: !project.archived })}>
          {project.archived ? 'Unarchive' : 'Archive'}
        </button>
        {confirming ? (
          <>
            <span className="text-sm text-red-500">Delete project and all its tasks?</span>
            <button type="button" className="btn-ghost text-red-500" onClick={() => onDelete(project.id)}>Yes, delete</button>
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
