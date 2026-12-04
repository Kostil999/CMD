import type { Progress } from '../game'
import { rankFor, streak } from '../game'
import { go } from './App'

export interface ScreenProps {
  progress: Progress
  update: (f: (p: Progress) => Progress) => void
}

export function RankBadge({ xp, compact }: { xp: number; compact?: boolean }) {
  const r = rankFor(xp)
  const pct = r.to ? Math.round(((xp - r.from) / (r.to - r.from)) * 100) : 100
  return (
    <div className={compact ? 'rank rank--compact' : 'rank'} title={r.to ? `До следующего звания ${r.to - xp} XP` : 'Максимальное звание'}>
      <span className="rank__lvl">{r.level}</span>
      <span className="rank__body">
        <span className="rank__title">{r.title}</span>
        <span className="rank__bar"><span style={{ width: `${pct}%` }} /></span>
      </span>
      <span className="rank__xp">{xp} XP</span>
    </div>
  )
}

export function Streak({ days }: { days: string[] }) {
  const n = streak(days)
  return (
    <div className={n ? 'streak streak--on' : 'streak'} title="Дней подряд с занятиями">
      <span className="streak__n">{n}</span>
      <span className="streak__l">{plural(n, 'день', 'дня', 'дней')} подряд</span>
    </div>
  )
}

export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100
  const b = a % 10
  if (a > 10 && a < 20) return many
  if (b > 1 && b < 5) return few
  if (b === 1) return one
  return many
}

export function Stars({ n, max = 3, big }: { n: number; max?: number; big?: boolean }) {
  return (
    <span className={big ? 'stars stars--big' : 'stars'} aria-label={`${n} из ${max} звезд`}>
      {Array.from({ length: max }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" className={i < n ? 'star star--on' : 'star'} style={{ animationDelay: `${i * 0.25}s` }}>
          <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
        </svg>
      ))}
    </span>
  )
}

export type NavId = 'map' | 'train' | 'sandbox' | 'ref' | 'me'

export function BottomNav({ active }: { active: NavId }) {
  const items: { id: NavId; label: string; path: string; icon: string }[] = [
    { id: 'map', label: 'Карта', path: '#/', icon: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15' },
    { id: 'train', label: 'Тренировка', path: '#/train', icon: 'M13 2L4 14h7l-1 8 9-12h-7z' },
    { id: 'sandbox', label: 'Песочница', path: '#/sandbox', icon: 'M3 5h18v14H3z M6 9l3 3-3 3 M11 15h6' },
    { id: 'ref', label: 'Справочник', path: '#/ref', icon: 'M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z M5 17a3 3 0 013-3h11' },
    { id: 'me', label: 'Профиль', path: '#/me', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8z M4 21a8 8 0 0116 0' }
  ]
  return (
    <nav className="bnav" aria-label="Разделы">
      {items.map(i => (
        <a key={i.id} href={i.path} className={active === i.id ? 'bnav__i bnav__i--on' : 'bnav__i'} aria-current={active === i.id ? 'page' : undefined} aria-label={i.label}>
          <svg viewBox="0 0 24 24" aria-hidden><path d={i.icon} /></svg>
          <span>{i.label}</span>
        </a>
      ))}
    </nav>
  )
}

export function BackBar({ to, title, children }: { to: string; title: string; children?: React.ReactNode }) {
  return (
    <header className="backbar">
      <button type="button" className="backbar__back" onClick={() => go(to)} aria-label="Назад">
        <svg viewBox="0 0 24 24" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <h1 className="backbar__title">{title}</h1>
      <div className="backbar__extra">{children}</div>
    </header>
  )
}
