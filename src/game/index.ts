// Game rules: sandboxes for lessons, scoring, progress. Pure TypeScript.
import { t } from '../i18n'
import { createShell, defaultFs, type Shell, type RunResult, type ExecutedCommand } from '../engine'
import type { Setup, Check, World, Mission } from '../content'

export const XP = {
  step: 10,
  lesson: 40,
  missionPerStar: 30,
  firstTry: 20
}

export const RANKS = [
  { xp: 0, title: 'Новичок' },
  { xp: 150, title: 'Пользователь' },
  { xp: 400, title: 'Знаток' },
  { xp: 800, title: 'Опытный' },
  { xp: 1400, title: 'Мастер консоли' },
  { xp: 2200, title: 'Сисадмин' },
  { xp: 3200, title: 'Легенда cmd' },
  { xp: 4500, title: 'Гуру консоли' },
  { xp: 6000, title: 'Повелитель терминала' },
  { xp: 8000, title: 'Архитектор систем' },
  { xp: 10500, title: 'Хранитель cmd' },
  { xp: 14000, title: 'Абсолют' }
]

export function rankFor(xp: number): { title: string; level: number; from: number; to: number | null } {
  let i = 0
  while (i + 1 < RANKS.length && xp >= RANKS[i + 1].xp) i++
  return { title: t(RANKS[i].title), level: i + 1, from: RANKS[i].xp, to: RANKS[i + 1]?.xp ?? null }
}

export function shellFor(setup?: Setup): Shell {
  const fs = defaultFs()
  for (const p of setup?.remove ?? []) {
    const abs = 'C:\\' + p
    if (fs.get(abs)) fs.remove(abs, true)
  }
  for (const [path, content] of Object.entries(setup?.files ?? {})) {
    const abs = 'C:\\' + path.replace(/\\$/, '')
    if (content === null) { if (!fs.isDir(abs)) fs.mkdir(abs) }
    else {
      const parent = fs.parentOf(abs)
      if (!fs.isDir(parent)) fs.mkdir(parent)
      fs.writeFile(abs, content)
    }
  }
  const sh = createShell({ fs })
  if (setup?.cwd && sh.fs.isDir(setup.cwd)) sh.cwd = setup.cwd
  setup?.prepare?.(sh)
  return sh
}

/** Tracks commands since a step/mission started and evaluates its check. */
export class Tracker {
  all: ExecutedCommand[] = []
  lines = 0
  constructor(public check: Check | undefined) {}
  reset(check: Check | undefined) { this.check = check; this.all = []; this.lines = 0 }
  feed(shell: Shell, line: string, result: RunResult): boolean {
    this.all.push(...result.commands)
    if (line.trim()) this.lines++
    if (!this.check) return false
    try {
      return this.check({ shell, result, last: result.commands, all: this.all, line })
    } catch {
      return false
    }
  }
}

export function starsFor(m: Mission, lines: number, hintsUsed: number): 1 | 2 | 3 {
  let s = 3
  if (lines > m.par) s--
  if (hintsUsed >= 1) s--
  if (hintsUsed >= m.hints.length) s = 1
  return Math.max(1, s) as 1 | 2 | 3
}

// ---------- progress ----------

export interface Stats {
  lines: number
  errors: number
  explained: number
  bats: number
  daily: number
  review: number
  speedRuns: number
  sandbox: number
  stories: number
  marathons: number
  hard: number
}

export interface Progress {
  xp: number
  /** lessonId -> number of completed steps; lesson is done when it equals steps.length */
  lessons: Record<string, number>
  /** missionId -> best stars */
  missions: Record<string, number>
  /** Days with activity, "2026-12-04" */
  days: string[]
  /** Commands the player has used at least once, lowercased */
  deck: string[]
  /** command -> last day it was used successfully */
  lastUsed: Record<string, string>
  /** day of the solved daily task */
  dailyDone: string | null
  /** daily tasks of the last days, so they are not repeated soon */
  dailyLog: { day: string; id: string }[]
  /** best results in speed mode */
  speedBest: number
  /** best number of solved drills in one marathon */
  marathonBest: number
  stats: Stats
  /** unlocked achievement ids */
  achievements: string[]
  settings: Settings
}

export interface Settings {
  fontScale: number
  sound: boolean
  reducedMotion: boolean
  /** Explain errors in plain words under the error line */
  explain: boolean
}

export const emptyProgress = (): Progress => ({
  xp: 0,
  lessons: {},
  missions: {},
  days: [],
  deck: [],
  lastUsed: {},
  dailyDone: null,
  dailyLog: [],
  speedBest: 0,
  marathonBest: 0,
  stats: { lines: 0, errors: 0, explained: 0, bats: 0, daily: 0, review: 0, speedRuns: 0, sandbox: 0, stories: 0, marathons: 0, hard: 0 },
  achievements: [],
  settings: { fontScale: 1, sound: true, reducedMotion: false, explain: true }
})

/** Fill fields that older saves do not have. */
export function normalize(p: Partial<Progress>): Progress {
  const e = emptyProgress()
  return {
    ...e,
    ...p,
    stats: { ...e.stats, ...(p.stats ?? {}) },
    settings: { ...e.settings, ...(p.settings ?? {}) },
    lessons: p.lessons ?? {},
    missions: p.missions ?? {},
    lastUsed: p.lastUsed ?? {},
    achievements: p.achievements ?? [],
    deck: p.deck ?? [],
    days: p.days ?? [],
    dailyLog: p.dailyLog ?? []
  }
}

/** Book-keeping after every command line, wherever it was typed. */
export function recordRun(p: Progress, r: RunResult, where: 'lesson' | 'mission' | 'sandbox' | 'drill', explained = 0): Progress {
  const today = dayKey(new Date())
  const okNames = r.commands.filter(c => c.code === 0 && !c.name.startsWith('<') && c.kind === 'builtin').map(c => c.name)
  const deck = [...p.deck]
  const lastUsed = { ...p.lastUsed }
  for (const n of okNames) {
    if (!deck.includes(n)) deck.push(n)
    lastUsed[n] = today
  }
  const errors = r.lines.filter(l => l.kind === 'err').length
  const bats = r.commands.filter(c => c.kind === 'batch').length
  const days = p.days.includes(today) ? p.days : [...p.days.slice(-120), today]
  return {
    ...p,
    deck,
    lastUsed,
    days,
    stats: {
      ...p.stats,
      lines: p.stats.lines + (r.commands.length ? 1 : 0),
      errors: p.stats.errors + errors,
      explained: p.stats.explained + explained,
      bats: p.stats.bats + bats,
      sandbox: p.stats.sandbox + (where === 'sandbox' && r.commands.length ? 1 : 0)
    }
  }
}

export function lessonDone(p: Progress, w: World, lessonId: string): boolean {
  const l = w.lessons.find(x => x.id === lessonId)
  return !!l && (p.lessons[lessonId] ?? 0) >= l.steps.length
}

export function worldLessonsDone(p: Progress, w: World): boolean {
  return w.lessons.every(l => lessonDone(p, w, l.id))
}

export function worldComplete(p: Progress, w: World): boolean {
  return !w.soon && worldLessonsDone(p, w) && w.missions.every(m => (p.missions[m.id] ?? 0) > 0)
}

export function worldStars(p: Progress, w: World): { got: number; max: number } {
  return { got: w.missions.reduce((s, m) => s + (p.missions[m.id] ?? 0), 0), max: w.missions.length * 3 }
}

export function worldUnlocked(p: Progress, worlds: World[], index: number): boolean {
  if (index === 0) return true
  const prev = worlds[index - 1]
  return !worlds[index].soon && worldComplete(p, prev)
}

/** Lessons unlock one after another; missions unlock when all lessons are done. */
export function lessonUnlocked(p: Progress, w: World, index: number): boolean {
  return index === 0 || lessonDone(p, w, w.lessons[index - 1].id)
}

export function streak(days: string[], today = dayKey(new Date())): number {
  const set = new Set(days)
  let n = 0
  const d = new Date(today + 'T12:00:00')
  if (!set.has(today)) d.setDate(d.getDate() - 1)
  while (set.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1) }
  return n
}

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Storage abstraction: localStorage in the browser, AsyncStorage in React Native. */
export interface Storage {
  load(): Progress | null
  save(p: Progress): void
}

export * from './practice'
export * from './achievements'
