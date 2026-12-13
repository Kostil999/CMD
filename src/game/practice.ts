// Daily task, spaced repetition and speed mode: which drills to offer.
import { DRILLS, WORLDS, CARDS, type Drill, type Lesson } from '../content'
import { dayKey, lessonDone, type Progress } from './index'
import { source } from '../i18n'

export const DAILY_XP = 50
export const REVIEW_XP = 15
export const SPEED_XP = 5
export const SPEED_SECONDS = 90
export const STALE_DAYS = 3
export const MARATHON_XP = 8
export const MARATHON_LIVES = 3
export const HARD_XP = 20
export const HARD_SET = 5

function hash(s: string): number {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}

// ---------- which lesson covers a drill ----------

/** Commands and their switches used in an answer: [["dir", ["/b"]], ["find", ["/c"]]]. */
export function answerParts(answer: string): [string, string[]][] {
  return answer
    .split(/\r?\n|&&|\|\||[&|(]/)
    .map(seg => seg.trim().replace(/^@/, '').replace(/^\)\s*else\s*/i, ''))
    .filter(Boolean)
    .map(seg => {
      const words = seg.split(/\s+/)
      const cmd = words[0].toLowerCase().replace(/\.exe$/, '')
      const sw = words.slice(1).filter(w => /^[/-][a-z?]/i.test(w)).map(w => w.toLowerCase().replace(/[:=].*$/, ''))
      return [cmd, sw] as [string, string[]]
    })
    .filter(([c]) => /^[a-z][a-z0-9.]*$/.test(c) && c !== 'else' && c !== 'do')
}

/** Special symbols an answer relies on; each must be in the "teaches" list of a passed lesson. */
export function answerSymbols(answer: string): string[] {
  const a = answer.replace(/\/\?/g, '').replace(/"[^"]*"/g, '""')
  const out: string[] = []
  if (/>>/.test(a)) out.push('>>')
  else if (/>/.test(a.replace(/\^>/g, ''))) out.push('>')
  if (/&&/.test(a)) out.push('&&')
  else if (/&/.test(a)) out.push('&')
  if (/\|\|/.test(a)) out.push('||')
  else if (/\|/.test(a)) out.push('|')
  const words = a.split(/\s+/).filter(w => !/^[/-]/.test(w) && !/%/.test(w))
  if (words.some(w => w.includes('*'))) out.push('*')
  if (words.some(w => w.includes('?'))) out.push('?')
  return out
}

function lessonCorpus(l: Lesson): string[] {
  const parts = [l.teaches.join('\n')]
  for (const x of l.steps) { const st = source(x); parts.push(st.text, st.task ?? '', st.hint ?? '', st.solve ?? '') }
  return parts.join('\n').toLowerCase().split(/\n/)
}

const wordRe = (w: string) => new RegExp(`(^|[^a-zа-я0-9_])${w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}([^a-zа-я0-9_]|$)`, 'i')

const FLAT = () => WORLDS.flatMap((w, wi) => w.lessons.map((l, li) => ({ world: wi, lesson: li, l })))

/** Lesson after which the drill can be asked: every command, switch and symbol of its answer has shown up in lessons by then,
 *  and the lessons that teach them (by their "teaches" list) are passed. Drills whose details never appear in lessons
 *  are tied to the last lesson of their command's world. */
function coverLesson(d: Drill): { world: number; lesson: number } | null {
  const flat = FLAT()
  const need = answerParts(d.answer)
  const symbols = answerSymbols(d.answer)
  const seen: string[] = []
  const taught: string[] = []
  let textIdx = -1
  for (let k = 0; k < flat.length; k++) {
    seen.push(...lessonCorpus(flat[k].l))
    taught.push(...flat[k].l.teaches)
    const ok = symbols.every(sym => taught.some(t => t.includes(sym))) && need.every(([c, sw]) => seen.some(line => wordRe(c).test(line)) &&
      sw.every(s => seen.some(line => wordRe(c).test(line) && line.includes(s))))
    if (ok) { textIdx = k; break }
  }
  if (textIdx < 0) {
    const card = CARDS.find(c => c.name === d.cmd)
    const w = card ? WORLDS.findIndex(x => x.id === card.world) : -1
    return w >= 0 && WORLDS[w].lessons.length ? { world: w, lesson: WORLDS[w].lessons.length - 1 } : null
  }
  // the lesson that really teaches a command comes later than a passing mention in an earlier text
  const firstTeaching = (match: (t: string) => boolean) => flat.findIndex(x => x.l.teaches.some(t => match(t.toLowerCase())))
  const head = (t: string) => t.split(/\s+/)[0]
  let idx = textIdx
  const words = new Set((d.answer.replace(/[?=]\S*/g, '') + ' ' + source(d).task).toLowerCase().split(/[^a-zа-я0-9]+/).filter(Boolean))
  const req = [
    firstTeaching(t => head(t) === d.cmd),
    // plain words a lesson is about (hosts, nul, errorlevel) mentioned in the answer or the task
    ...[...words].map(w => firstTeaching(t => /^[a-z]+$/.test(t) && t === w))
  ]
  for (const r of req) if (r > idx) idx = r
  return { world: flat[idx].world, lesson: flat[idx].lesson }
}

let coverCache: Map<string, { world: number; lesson: number } | null> | null = null
export function drillCover(d: Drill) {
  if (!coverCache) coverCache = new Map(DRILLS.map(x => [x.id, coverLesson(x)]))
  return coverCache.get(d.id) ?? null
}

/** Drills about things the player has already passed in lessons. Beginners get the very first ones. */
export function availableDrills(p: Progress): Drill[] {
  const passed = DRILLS.filter(d => {
    if (d.hard) return false
    const c = drillCover(d)
    if (!c) return false
    const w = WORLDS[c.world]
    return lessonDone(p, w, w.lessons[c.lesson].id)
  })
  if (passed.length) return passed
  const first = DRILLS.filter(d => !d.hard && drillCover(d)?.world === 0 && drillCover(d)?.lesson === 0)
  return first.length ? first : DRILLS.slice(0, 2)
}

/** Hard drills whose main command the player already knows. */
export function hardDrills(p: Progress): Drill[] {
  return DRILLS.filter(d => d.hard && p.deck.includes(d.cmd))
}

function shuffle<T>(list: T[], seed: number): T[] {
  const out = [...list]
  let s = seed >>> 0
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    const j = s % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Marathon: every known drill once, hard ones included, in random order. */
export function marathonQueue(p: Progress, seed = Date.now()): Drill[] {
  return shuffle([...availableDrills(p), ...hardDrills(p)], seed)
}

/** A set of hard drills for one session. */
export function hardSet(p: Progress, seed = Date.now()): Drill[] {
  return shuffle(hardDrills(p), seed).slice(0, HARD_SET)
}

/** How many recent daily tasks are not repeated, depending on how many drills there are to choose from. */
function recentWindow(n: number): number {
  return Math.min(DAILY_MEMORY, Math.max(0, Math.floor(n * 0.75)))
}
export const DAILY_MEMORY = 40

/** Today's task. Stays the same all day once picked (see withDaily). A new pick avoids recent tasks
 *  and the commands of the last two days, so the same exercise comes back rarely. */
export function dailyDrill(p: Progress, today = dayKey(new Date())): Drill {
  const log = p.dailyLog ?? []
  const fixed = log.find(x => x.day === today)
  const kept = fixed && DRILLS.find(d => d.id === fixed.id)
  if (kept) return kept
  const list = availableDrills(p)
  const past = log.filter(x => x.day < today)
  const recent = new Set(past.slice(-recentWindow(list.length)).map(x => x.id))
  const recentCmds = new Set(past.slice(-2).map(x => DRILLS.find(d => d.id === x.id)?.cmd))
  let pool = list.filter(d => !recent.has(d.id))
  if (!pool.length) pool = list.filter(d => d.id !== past[past.length - 1]?.id)
  if (!pool.length) pool = list
  const fresh = pool.filter(d => !recentCmds.has(d.cmd))
  if (fresh.length) pool = fresh
  return pool[hash(today + 'cmd') % pool.length]
}

/** Remember today's task so it does not change during the day and is not repeated soon. */
export function withDaily(p: Progress, today = dayKey(new Date())): Progress {
  const log = p.dailyLog ?? []
  if (log.some(x => x.day === today)) return p
  const d = dailyDrill(p, today)
  return { ...p, dailyLog: [...log.filter(x => x.day < today), { day: today, id: d.id }].slice(-DAILY_MEMORY) }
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
  return shuffle(availableDrills(p), seed)
}
