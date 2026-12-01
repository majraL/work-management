import { projectBrand } from '../lib/color'
import type { Company, Project } from '../lib/types'

/** Project name on its brand color (accessible text color), or plain text when it has none. */
export function ProjectTag({ project, companies, size = 'sm' }: {
  project: Project
  companies: Company[]
  size?: 'sm' | 'lg'
}) {
  const brand = projectBrand(project, companies)
  if (!brand) return <>{project.name}</>
  return (
    <span className={`inline-block max-w-full truncate rounded-md align-middle ${size === 'lg' ? 'px-2.5 py-0.5' : 'px-2 py-0.5'}`}
      style={{ backgroundColor: brand.bg, color: brand.fg }}>
      {project.name}
    </span>
  )
}
