import { describe, it, expect } from 'vitest'
import { WORLDS, TRAIN_SETS, DRILLS, CARDS } from '../content'
import { ALL_COMMANDS } from '../engine'
import { shellFor, Tracker } from './index'

/** Every mission must be solvable by its own sample solution. */
describe('missions are solvable', () => {
  for (const w of [...WORLDS, ...TRAIN_SETS]) {
    for (const m of w.missions) {
      it(`${w.id} ${m.title}`, () => {
        const sh = shellFor(m.setup)
        const t = new Tracker(m.check)
        let ok = false
        for (const line of m.solution.split('\n')) {
          const r = sh.run(line)
          ok = t.feed(sh, line, r) || ok
          if (r.ask && /Y\/N|Y\(да\)|Yes\/No|\[Y/i.test(r.ask)) ok = t.feed(sh, 'y', sh.run('y')) || ok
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

describe('drills are solvable', () => {
  for (const d of DRILLS) {
    it(d.id, () => {
      const sh = shellFor(d.setup)
      const t = new Tracker(d.check)
      let ok = false
      for (const line of d.answer.split('\n')) ok = t.feed(sh, line, sh.run(line)) || ok
      expect(ok, d.answer).toBe(true)
      expect(ALL_COMMANDS.some(c => c.names.includes(d.cmd)), d.cmd).toBe(true)
    })
  }
})

describe('cards cover real commands', () => {
  it('every card is a command and every visible command has a card', () => {
    const names = new Set(ALL_COMMANDS.flatMap(c => c.names))
    for (const c of CARDS) expect(names.has(c.name), c.name).toBe(true)
    for (const c of ALL_COMMANDS.filter(x => !x.hidden)) expect(CARDS.some(k => c.names.includes(k.name)), c.names[0]).toBe(true)
  })
})

describe('why it matters', () => {
  it('every lesson from world 4 on explains what it is for', async () => {
    const { WORLDS, WHY } = await import('../content')
    for (const w of WORLDS.slice(3).filter(x => !x.soon)) {
      for (const l of w.lessons) {
        const y = WHY[l.id]
        expect(y, l.id).toBeTruthy()
        for (const t of [y.what, y.real]) {
          expect(t.length, l.id).toBeGreaterThan(40)
          expect(t, l.id).not.toMatch(/[\u2013\u2014\u2026\u00ab\u00bb\u00a0\u200b-\u200f\ufeff]/)
        }
      }
    }
  })
})
