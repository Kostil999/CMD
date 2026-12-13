// Puts the chosen language into the content: lessons, missions, drills, cards, "Зачем?" and achievements.
// Content is written in Russian; a translation is looked up by a stable key (ids, not positions in text),
// so editing a Russian text never silently picks up a wrong translation of another one.
// Only what the player reads is translated. Commands, file names, checks and answers stay as they are,
// so every task is solved the same way in every language.
import { WORLDS, TRAIN_SETS, DRILLS, CARDS, SYNTAX, WHY } from '../content'
import { ACHIEVEMENTS } from './achievements'
import { tk, keepSource } from '../i18n'

export interface Entry {
  key: string
  ru: string
  set: (s: string) => void
}

const CYR = /[А-Яа-яЁё]/

/** Prose hints (not a command to type): the UI shows them without "type in the terminal". */
export const PROSE_HINT = /Напечатай|Стрелка|Любое слово|Просто/

/** Commands written in a Russian hint: "md a, потом cd a" or one per line. */
export const hintCommands = (hint: string): string[] =>
  hint.split(/,\s*(?:потом|затем)\s+|\n/).map(s => s.trim()).filter(Boolean)

/** Every translatable text of the content, with its key. Only texts that contain Russian letters. */
export function contentEntries(): Entry[] {
  const out: Entry[] = []
  // obj[field] is the text; before the first change the Russian original is kept (see keepSource)
  const add = <T extends object>(key: string, obj: T, field: keyof T, after?: (s: string) => void) => {
    const ru = obj[field]
    if (typeof ru === 'string' && CYR.test(ru)) out.push({ key, ru, set: s => { keepSource(obj); (obj as Record<keyof T, unknown>)[field] = s; after?.(s) } })
  }
  for (const w of [...WORLDS, ...TRAIN_SETS]) {
    add(`${w.id}.title`, w, 'title')
    add(`${w.id}.tagline`, w, 'tagline')
    for (const l of w.lessons) {
      add(`${l.id}.title`, l, 'title')
      l.steps.forEach((st, i) => {
        const k = `${l.id}.${i + 1}`
        add(`${k}.text`, st, 'text')
        add(`${k}.task`, st, 'task')
        const ruHint = st.hint
        // the Russian hint may double as the solution: keep it for "show solution" and tests
        add(`${k}.hint`, st, 'hint', () => {
          if (ruHint && PROSE_HINT.test(ruHint)) st.prose = true
          else if (ruHint && !st.solve) st.solve = hintCommands(ruHint).join('\n')
        })
        add(`${k}.done`, st, 'done')
      })
    }
    for (const m of w.missions) {
      add(`${m.id}.title`, m, 'title')
      add(`${m.id}.story`, m, 'story')
      m.hints.forEach((_, i) => add(`${m.id}.hint${i + 1}`, m.hints, i))
    }
  }
  for (const d of DRILLS) add(`${d.id}.task`, d, 'task')
  for (const c of CARDS) {
    c.examples.forEach((ex, i) => {
      add(`card.${c.name}.${i + 1}.cmd`, ex, 0)
      add(`card.${c.name}.${i + 1}`, ex, 1)
    })
    add(`card.${c.name}.tip`, c, 'tip')
  }
  for (const [w, rows] of Object.entries(SYNTAX)) {
    rows.forEach((r, i) => {
      add(`syntax.${w}.${i + 1}.sym`, r, 0)
      add(`syntax.${w}.${i + 1}`, r, 1)
    })
  }
  for (const [id, y] of Object.entries(WHY)) {
    add(`why.${id}.what`, y, 'what')
    add(`why.${id}.real`, y, 'real')
  }
  for (const a of ACHIEVEMENTS) {
    add(`ach.${a.id}.title`, a, 'title')
    add(`ach.${a.id}.desc`, a, 'desc')
  }
  return out
}

let applied = false

/** Translate the content in place for the current language. Called once at start, before the first screen. */
export function localizeContent() {
  if (applied) return
  applied = true
  for (const e of contentEntries()) {
    const s = tk(e.key, e.ru)
    if (s !== e.ru) e.set(s)
  }
}
