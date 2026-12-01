import type { Company, Project } from './types'

/** WCAG relative luminance of a #rrggbb color. */
function luminance(hex: string): number {
  const n = hex.replace('#', '')
  const full = n.length === 3 ? [...n].map((c) => c + c).join('') : n
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}

function darken(hex: string, amount: number): string {
  const n = hex.replace('#', '')
  return '#' + [0, 2, 4]
    .map((i) => Math.round(parseInt(n.slice(i, i + 2), 16) * (1 - amount)).toString(16).padStart(2, '0'))
    .join('')
}

const WHITE = '#ffffff'
const INK = '#111111'
const AA = 4.5 // WCAG AA for normal-size text

/**
 * Background + text pair for a brand color that passes WCAG AA.
 * White text when it passes; dark text on light brands (yellow, gold);
 * otherwise the brand is darkened just enough for white to pass.
 */
export function brandPair(hex: string): { bg: string; fg: string } {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return { bg: hex, fg: INK }
  if (contrast(hex, WHITE) >= AA) return { bg: hex, fg: WHITE }
  if (luminance(hex) >= 0.3) return { bg: hex, fg: INK }
  for (let step = 0.04; step <= 0.6; step += 0.04) {
    const bg = darken(hex, step)
    if (contrast(bg, WHITE) >= AA) return { bg, fg: WHITE }
  }
  return { bg: hex, fg: INK }
}

/** A project shows its own brand color when it differs from its company's color. */
export function projectBrand(project: Project, companies: Company[]): { bg: string; fg: string } | null {
  const company = companies.find((c) => c.id === project.company_id)
  if (company && company.color.toLowerCase() === project.color.toLowerCase()) return null
  return brandPair(project.color)
}
