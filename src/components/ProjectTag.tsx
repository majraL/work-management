import type { Project } from '../lib/types'

/** Project name with a small dot in its brand color. Strong color is kept for priority. */
export function ProjectTag({ project, size = 'sm' }: { project: Project; size?: 'sm' | 'lg' }) {
  return (
    <span className={`flex min-w-0 items-center ${size === 'lg' ? 'gap-3' : 'gap-2'}`}>
      <span aria-hidden="true" className={`shrink-0 rounded-full ${size === 'lg' ? 'size-3' : 'size-2.5'}`}
        style={{ backgroundColor: project.color }} />
      <span className="truncate">{project.name}</span>
    </span>
  )
}
