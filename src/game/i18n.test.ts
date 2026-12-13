// Translations: every text a player reads is translated, nothing is lost on the way,
// and lessons, missions and drills still pass in German and English.
import { describe, it, expect } from 'vitest'
import { setLang, type Dict, type Lang } from '../i18n'

const DICTS = import.meta.glob<Dict>('../i18n/*/*.json', { eager: true, import: 'default' })
const SOURCES = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts'], { eager: true, query: '?raw', import: 'default' })

const load = (l: Lang): Dict => {
  const d: Dict = {}
  for (const [p, part] of Object.entries(DICTS)) if (p.startsWith(`../i18n/${l}/`)) Object.assign(d, part)
  return d
}

/** Commands and system words that stay as they are: Russian file names and Russian Windows output. */
const KEEP = /\.(hint\d?|cmd|sym)$/

const uiKeys = (): Set<string> => {
  const keys = new Set<string>()
  for (const src of Object.values(SOURCES)) {
    // command summaries are shown through t(c.summary) in the reference and the collection
    for (const m of src.matchAll(/\bsummary: '([^']*)'/g)) keys.add(m[1])
    for (const m of src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)) keys.add(m[1].replace(/\\'/g, "'").replace(/\\n/g, '\n').replace(/\\\\/g, '\\'))
  }
  return keys
}

for (const lang of ['de', 'en'] as const) {
  describe(`translation ${lang}`, async () => {
    const dict = load(lang)
    setLang(lang, dict)
    const { contentEntries, localizeContent, PROSE_HINT } = await import('./localize')
    const entries = contentEntries()

    it('covers every content text', () => {
      const missing = entries.filter(e => !(e.key in dict) && (!KEEP.test(e.key) || PROSE_HINT.test(e.ru))).map(e => e.key)
      expect(missing).toEqual([])
    })

    it('covers every interface text', () => {
      const missing = [...uiKeys()].filter(k => /[А-Яа-яЁё]/.test(k) && !(k in dict))
      expect(missing).toEqual([])
    })

    it('has no keys that nothing uses', () => {
      const used = new Set([...entries.map(e => e.key), ...uiKeys(), ...RANK_TITLES])
      expect(Object.keys(dict).filter(k => !used.has(k))).toEqual([])
    })

    it('keeps code, placeholders and line breaks', () => {
      const bad: string[] = []
      const ru = new Map<string, string>([...entries.map(e => [e.key, e.ru] as [string, string]), ...[...uiKeys()].map(k => [k, k] as [string, string])])
      for (const [k, v] of Object.entries(dict)) {
        const src = ru.get(k)
        if (src === undefined) continue
        const count = (s: string, re: RegExp) => (s.match(re) ?? []).length
        // a translation may add code (Russian output of the simulated Windows), but never lose it
        if (count(v, /`/g) < count(src, /`/g) || count(v, /`/g) % 2) bad.push(`${k}: backticks`)
        if (count(src, /\*\*/g) !== count(v, /\*\*/g)) bad.push(`${k}: bold`)
        if ([...src.matchAll(/\{\d\}/g)].map(m => m[0]).sort().join() !== [...v.matchAll(/\{\d\}/g)].map(m => m[0]).sort().join()) bad.push(`${k}: placeholders`)
        if (count(src, /\n\n/g) !== count(v, /\n\n/g)) bad.push(`${k}: paragraphs`)
      }
      expect(bad).toEqual([])
    })

    it('follows the text rules: no long dashes, guillemets or one-character ellipsis', () => {
      expect(Object.entries(dict).filter(([, v]) => /[—–«»… ​]/.test(v)).map(([k]) => k)).toEqual([])
    })

    it('lessons, missions and drills still pass', async () => {
      localizeContent()
      const { WORLDS, TRAIN_SETS, DRILLS } = await import('../content')
      const { shellFor, Tracker } = await import('./index')
      const { hintCommands } = await import('./localize')
      const fail: string[] = []
      for (const w of WORLDS) for (const l of w.lessons) {
        const sh = shellFor(l.setup)
        l.steps.forEach((s, i) => {
          if (!s.check || !s.hint || (!s.solve && (s.prose || PROSE_HINT.test(s.hint)))) return
          const t = new Tracker(s.check)
          let ok = false
          for (const c of s.solve ? s.solve.split('\n') : hintCommands(s.hint)) ok = t.feed(sh, c, sh.run(c)) || ok
          if (!ok) fail.push(`${l.id} step ${i + 1}`)
        })
      }
      for (const w of [...WORLDS, ...TRAIN_SETS]) for (const m of w.missions) {
        const sh = shellFor(m.setup)
        const t = new Tracker(m.check)
        let ok = false
        for (const line of m.solution.split('\n')) {
          const r = sh.run(line)
          ok = t.feed(sh, line, r) || ok
          if (r.ask && /Y\/N|Y\(да\)|Yes\/No|\[Y/i.test(r.ask)) ok = t.feed(sh, 'y', sh.run('y')) || ok
        }
        if (!ok) fail.push(m.id)
      }
      for (const d of DRILLS) {
        const sh = shellFor(d.setup)
        const t = new Tracker(d.check)
        let ok = false
        for (const line of d.answer.split('\n')) ok = t.feed(sh, line, sh.run(line)) || ok
        if (!ok) fail.push(d.id)
      }
      expect(fail).toEqual([])
    })
  })
}

const RANK_TITLES = [...(Object.entries(SOURCES).find(([p]) => /game\/index\.ts$|^\.\/index\.ts$/.test(p))?.[1] ?? '').matchAll(/title: '([^']+)'/g)].map(m => m[1])
