import type { Company, Project } from './types'

/** True when a project has its own brand color instead of its company's. */
export function hasOwnColor(project: Project, companies: Company[]): boolean {
  const company = companies.find((c) => c.id === project.company_id)
  return company?.color.toLowerCase() !== project.color.toLowerCase()
}
