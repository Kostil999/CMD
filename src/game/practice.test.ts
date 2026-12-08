import { describe, it, expect } from 'vitest'
import { emptyProgress, dailyDrill, withDaily, availableDrills, drillCover, staleCommands, reviewSet, speedQueue, newAchievements, normalize, recordRun, streak, type Progress } from './index'
import { WORLDS, DRILLS } from '../content'
import { createShell } from '../engine'

describe('practice', () => {
  const passed = (worlds: number): Progress => ({
    ...emptyProgress(),
    lessons: Object.fromEntries(WORLDS.slice(0, worlds).flatMap(w => w.lessons.map(l => [l.id, l.steps.length])))
  })
  const nextDay = (d: string) => new Date(new Date(d + 'T12:00:00Z').getTime() + 86_400_000).toISOString().slice(0, 10)
  it('daily task is stable for a day', () => {
    const p = passed(2)
    const a = dailyDrill(p, '2026-12-04')
    expect(dailyDrill(p, '2026-12-04').id).toBe(a.id)
    const q = withDaily(p, '2026-12-04')
    // learning more during the day does not change today's task
    expect(dailyDrill({ ...q, lessons: passed(7).lessons }, '2026-12-04').id).toBe(a.id)
  })
  it('daily task asks only about passed lessons', () => {
    for (let w = 1; w <= 7; w++) {
      const p = passed(w)
      for (const d of availableDrills(p)) expect(drillCover(d)!.world).toBeLessThan(w)
    }
  })
  it('every simple drill is tied to a lesson', () => {
    for (const d of DRILLS.filter(x => !x.hard)) expect(drillCover(d), d.id).toBeTruthy()
  })
  it('daily task rarely repeats and changes the command every day', () => {
    for (const worlds of [2, 4, 7]) {
      let p = passed(worlds)
      let day = '2026-12-01'
      const ids: string[] = []
      for (let i = 0; i < 90; i++) {
        p = withDaily(p, day)
        ids.push(dailyDrill(p, day).id)
        day = nextDay(day)
      }
      const n = availableDrills(passed(worlds)).length
      const gap = Math.min(10, Math.floor(n * 0.75))
      for (let i = 1; i < ids.length; i++) {
        expect(ids.slice(Math.max(0, i - gap), i)).not.toContain(ids[i])
        const cmd = (id: string) => DRILLS.find(d => d.id === id)!.cmd
        expect(cmd(ids[i])).not.toBe(cmd(ids[i - 1]))
      }
    }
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
