import { describe, it, expect } from 'vitest'
import { emptyProgress, dailyDrill, staleCommands, reviewSet, speedQueue, newAchievements, normalize, recordRun, streak } from './index'
import { createShell } from '../engine'

describe('practice', () => {
  it('daily task is stable for a day and uses known commands', () => {
    const p = { ...emptyProgress(), deck: ['dir', 'cd', 'md', 'copy'] }
    const a = dailyDrill(p, '2026-12-04')
    expect(dailyDrill(p, '2026-12-04').id).toBe(a.id)
    expect(p.deck).toContain(a.cmd)
  })
  it('beginners still get a daily task', () => {
    expect(dailyDrill(emptyProgress(), '2026-12-04')).toBeTruthy()
  })
  it('finds stale commands and builds a review', () => {
    const p = { ...emptyProgress(), deck: ['dir', 'cd', 'md'], lastUsed: { dir: '2026-11-20', cd: '2026-12-03', md: '2026-11-28' } }
    expect(staleCommands(p, '2026-12-04')).toEqual(['dir', 'md'])
    const r = reviewSet(p, '2026-12-04')
    expect(r.stale).toBe(true)
    expect(r.drills.map(d => d.cmd)).toEqual(['dir', 'md'])
  })
  it('speed queue is a permutation', () => {
    const p = { ...emptyProgress(), deck: ['dir', 'cd', 'md', 'copy', 'del'] }
    const q = speedQueue(p, 42)
    expect(new Set(q.map(d => d.id)).size).toBe(q.length)
  })
})

describe('progress', () => {
  it('records runs: deck, last used, errors, bats', () => {
    const sh = createShell()
    let p = emptyProgress()
    p = recordRun(p, sh.run('dir'), 'sandbox')
    p = recordRun(p, sh.run('cd nope'), 'sandbox', 1)
    sh.run('echo @echo hi> t.bat')
    p = recordRun(p, sh.run('t'), 'sandbox')
    expect(p.deck).toContain('dir')
    expect(p.deck).not.toContain('t')
    expect(p.stats.errors).toBe(1)
    expect(p.stats.explained).toBe(1)
    expect(p.stats.bats).toBe(1)
    expect(p.stats.sandbox).toBe(3)
    expect(streak(p.days)).toBe(1)
  })
  it('achievements unlock once', () => {
    let p = emptyProgress()
    p = { ...p, stats: { ...p.stats, lines: 1, bats: 1 } }
    const ids = newAchievements(p).map(a => a.id)
    expect(ids).toEqual(expect.arrayContaining(['first', 'bat']))
    p = { ...p, achievements: ids }
    expect(newAchievements(p)).toEqual([])
  })
  it('old saves are upgraded', () => {
    const old = { xp: 120, lessons: { 'w1-l1': 6 }, missions: {}, days: [], deck: ['dir'], settings: { fontScale: 1, sound: true, reducedMotion: false } }
    const p = normalize(old as never)
    expect(p.stats.lines).toBe(0)
    expect(p.settings.explain).toBe(true)
    expect(p.lessons['w1-l1']).toBe(6)
  })
})
