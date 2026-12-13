// Display size presets: each one is a fixed, tested layout.
import { t } from '../i18n'
// scale: interface text size, cols: characters per terminal line (like a real console window width).
export interface SizePreset {
  scale: number
  label: string
  cols: number
  note: string
}

export const SIZE_PRESETS: SizePreset[] = [
  { scale: 0.9, label: t('Компактный'), cols: 56, note: t('Больше текста на экране, вывод dir целиком') },
  { scale: 1, label: t('Обычный'), cols: 50, note: t('Сбалансированный вид') },
  { scale: 1.15, label: t('Крупный'), cols: 42, note: t('Легче читать, длинные строки переносятся') },
  { scale: 1.3, label: t('Очень крупный'), cols: 36, note: t('Максимально крупный текст') }
]

export function presetFor(scale: number): SizePreset {
  return SIZE_PRESETS.reduce((best, p) => (Math.abs(p.scale - scale) < Math.abs(best.scale - scale) ? p : best), SIZE_PRESETS[1])
}

/** Width of one monospace character relative to the font size, measured once after fonts load. */
let ratio = 0.6
export function measureMonoRatio(): number {
  if (typeof document === 'undefined') return ratio
  const span = document.createElement('span')
  span.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font-size:100px;font-family:var(--mono)'
  span.textContent = 'M'.repeat(20)
  document.body.appendChild(span)
  const w = span.getBoundingClientRect().width
  span.remove()
  if (w > 0) ratio = w / 2000
  return ratio
}
export const monoRatio = () => ratio

export const SIZE_EVENT = 'cmd-size-change'
