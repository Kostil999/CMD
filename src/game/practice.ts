// Daily task, spaced repetition and speed mode: which drills to offer.
import { DRILLS, type Drill } from '../content'
import { dayKey, type Progress } from './index'

export const DAILY_XP = 50
export const REVIEW_XP = 15
export const SPEED_XP = 5
export const SPEED_SECONDS = 90
export const STALE_DAYS = 3

function hash(s: string): number {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}

/** Drills for commands the player has already used. Beginners get the first few. */
export function availableDrills(p: Progress): Drill[] {
  const known = DRILLS.filter(d => p.deck.includes(d.cmd))
  return known.length >= 3 ? known : DRILLS.slice(0, 4)
}

export function dailyDrill(p: Progress, today = dayKey(new Date())): Drill {
  const list = availableDrills(p)
  return list[hash(today + 'cmd') % list.length]
}

export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86_400_000)
}

/** Learned commands not practised for a while, oldest first. */
export function staleCommands(p: Progress, today = dayKey(new Date())): string[] {
  const withDrills = new Set(DRILLS.map(d => d.cmd))
  return p.deck
    .filter(c => withDrills.has(c))
    .map(c => ({ c, age: p.lastUsed[c] ? daysBetween(p.lastUsed[c], today) : 99 }))
    .filter(x => x.age >= STALE_DAYS)
    .sort((a, b) => b.age - a.age)
    .map(x => x.c)
}

/** Up to 5 drills, one per stale command. With nothing stale, the commands used longest ago. */
export function reviewSet(p: Progress, today = dayKey(new Date())): { drills: Drill[]; stale: boolean } {
  let cmds = staleCommands(p, today)
  const stale = cmds.length > 0
  if (!stale) {
    const withDrills = new Set(DRILLS.map(d => d.cmd))
    cmds = p.deck.filter(c => withDrills.has(c)).sort((a, b) => (p.lastUsed[a] ?? '').localeCompare(p.lastUsed[b] ?? ''))
  }
  const drills = cmds.slice(0, 5).map(c => {
    const opts = DRILLS.filter(d => d.cmd === c)
    return opts[hash(today + c) % opts.length]
  })
  return { drills: drills.length ? drills : availableDrills(p).slice(0, 3), stale }
}

/** Shuffled drills for a speed run. */
export function speedQueue(p: Progress, seed = Date.now()): Drill[] {
  const list = [...availableDrills(p)]
  let s = seed >>> 0
  for (let i = list.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    const j = s % (i + 1)
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}
