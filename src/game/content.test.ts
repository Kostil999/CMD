import { describe, it, expect } from 'vitest'
import { WORLDS } from '../content'
import { shellFor, Tracker } from './index'

/** Every mission must be solvable by its own sample solution. */
describe('missions are solvable', () => {
  for (const w of WORLDS) {
    for (const m of w.missions) {
      it(`${w.id} ${m.title}`, () => {
        const sh = shellFor(m.setup)
        const t = new Tracker(m.check)
        let ok = false
        for (const line of m.solution.split('\n')) {
          const r = sh.run(line)
          ok = t.feed(sh, line, r) || ok
          if (r.ask) ok = t.feed(sh, 'y', sh.run('y')) || ok
        }
        expect(ok).toBe(true)
      })
    }
  }
})

/** Lesson steps whose hints are plain commands must pass with those commands. */
describe('lesson hints work', () => {
  const asCommands = (hint: string): string[] =>
    hint.split(/,\s*(?:потом|затем)\s+|\n/).map(s => s.trim()).filter(Boolean)
  for (const w of WORLDS) {
    for (const l of w.lessons) {
      it(`${w.id} ${l.title}`, () => {
        const sh = shellFor(l.setup)
        l.steps.forEach((s, i) => {
          if (!s.check || !s.hint) return
          if (!s.solve && /Напечатай|Стрелка|Любое слово|Просто/.test(s.hint)) return
          const cmds = s.solve ? s.solve.split('\n') : asCommands(s.hint)
          const t = new Tracker(s.check)
          let ok = false
          for (const c of cmds) {
            const r = sh.run(c)
            ok = t.feed(sh, c, r) || ok
          }
          expect(ok, `step ${i + 1}: ${s.hint}`).toBe(true)
        })
      })
    }
  }
})
