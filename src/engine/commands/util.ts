import type { FsNode } from '../vfs'
import { formatDate, formatTime } from '../shell'

export const SERIAL = '5A3C-1F2E'

/** 51234567890 -> "51 234 567 890" (plain spaces, like a console with a monospace font). */
export function groupDigits(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

export function stamp(node: FsNode): string {
  const d = new Date(node.mtime)
  return `${formatDate(d)}  ${formatTime(d)}`
}

export function isYes(answer: string): boolean {
  return /^(y|yes|д|да|a|all)$/i.test(answer.trim())
}

export function isAll(answer: string): boolean {
  return /^(a|all|все)$/i.test(answer.trim())
}

export function unquote(s: string): string {
  const t = s.trim()
  return t.length >= 2 && t.startsWith('"') && t.endsWith('"') ? t.slice(1, -1) : t
}
