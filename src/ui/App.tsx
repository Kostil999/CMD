import { useEffect, useState } from 'react'
import { WORLDS, TRAIN_SETS } from '../content'
import { rankFor, newAchievements, withDaily } from '../game'
import { useProgress } from './store'
import { MapScreen } from './MapScreen'
import { WorldScreen } from './WorldScreen'
import { LessonScreen, MissionScreen } from './Play'
import { Sandbox } from './Sandbox'
import { Reference } from './Reference'
import { setSound, sfx } from './sound'
import { presetFor, measureMonoRatio, SIZE_EVENT } from './sizes'
import { Train } from './Train'
import { DrillScreen, type DrillMode } from './Drill'
import { Cheat } from './Cheat'
import { Profile } from './Profile'
import { Settings } from './Settings'
import { t } from '../i18n'

export type Route =
  | { name: 'map' }
  | { name: 'world'; id: string }
  | { name: 'lesson'; id: string }
  | { name: 'mission'; id: string }
  | { name: 'sandbox'; cmd?: string }
  | { name: 'ref'; tab?: string }
  | { name: 'train' }
  | { name: 'drill'; mode: DrillMode }
  | { name: 'cheat'; id: string }
  | { name: 'me' }
  | { name: 'settings' }

export function parseHash(h: string): Route {
  const [, a, b] = h.replace(/^#/, '').split('/')
  if (a === 'w' && b) return { name: 'world', id: b }
  if (a === 'l' && b) return { name: 'lesson', id: b }
  if (a === 'm' && b) return { name: 'mission', id: b }
  if (a === 'sandbox') return { name: 'sandbox', cmd: b ? decodeURIComponent(b) : undefined }
  if (a === 'ref') return { name: 'ref', tab: b }
  if (a === 'train') return { name: 'train' }
  if (a === 'drill' && (b === 'daily' || b === 'review' || b === 'speed' || b === 'marathon' || b === 'hard')) return { name: 'drill', mode: b }
  if (a === 'cheat' && b) return { name: 'cheat', id: b }
  if (a === 'me') return { name: 'me' }
  if (a === 'settings') return { name: 'settings' }
  return { name: 'map' }
}

export const go = (path: string) => { location.hash = path }

export function findLesson(id: string) {
  for (const w of WORLDS) {
    const i = w.lessons.findIndex(l => l.id === id)
    if (i >= 0) return { world: w, lesson: w.lessons[i], index: i }
  }
  return null
}

export function findMission(id: string) {
  for (const w of [...WORLDS, ...TRAIN_SETS]) {
    const i = w.missions.findIndex(m => m.id === id)
    if (i >= 0) return { world: w, mission: w.missions[i], index: i }
  }
  return null
}

export function App() {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash))
  const [progress, update] = useProgress()
  const [toast, setToast] = useState<string | null>(null)
  const [prevRank, setPrevRank] = useState(() => rankFor(progress.xp).level)

  useEffect(() => {
    const on = () => { setRoute(parseHash(location.hash)); window.scrollTo(0, 0); document.getElementById('root')?.scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])

  // fix today's task once, so it stays the same all day and is not repeated soon
  useEffect(() => { update(p => withDaily(p)) }, [route, update])

  useEffect(() => { setSound(progress.settings.sound) }, [progress.settings.sound])
  useEffect(() => {
    const preset = presetFor(progress.settings.fontScale)
    document.documentElement.style.setProperty('--font-scale', String(preset.scale))
    document.documentElement.style.setProperty('--term-cols', String(preset.cols))
    measureMonoRatio()
    document.fonts?.ready.then(() => { measureMonoRatio(); dispatchEvent(new Event(SIZE_EVENT)) })
    dispatchEvent(new Event(SIZE_EVENT))
    document.documentElement.classList.toggle('reduce-motion', progress.settings.reducedMotion)
  }, [progress.settings])

  // achievements: unlock and announce
  useEffect(() => {
    const fresh = newAchievements(progress)
    if (!fresh.length) return
    update(p => ({ ...p, achievements: [...p.achievements, ...fresh.map(a => a.id)] }))
    setToast(fresh.length <= 2 ? t('Достижение: {0}', fresh.map(a => a.title).join(', ')) : t('Новые достижения: {0}. Смотри в профиле', fresh.length))
    sfx.win()
  }, [progress, update])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    const r = rankFor(progress.xp)
    if (r.level > prevRank) {
      setToast(t('Новое звание: {0}', r.title))
    }
    setPrevRank(r.level)
  }, [progress.xp, prevRank])

  const props = { progress, update }
  let screen
  switch (route.name) {
    case 'world': screen = <WorldScreen id={route.id} {...props} />; break
    case 'lesson': screen = <LessonScreen key={route.id} id={route.id} {...props} />; break
    case 'mission': screen = <MissionScreen key={route.id} id={route.id} {...props} />; break
    case 'sandbox': screen = <Sandbox cmd={route.cmd} {...props} />; break
    case 'ref': screen = <Reference tab={route.tab} {...props} />; break
    case 'train': screen = <Train {...props} />; break
    case 'drill': screen = <DrillScreen key={route.mode + location.hash} mode={route.mode} {...props} />; break
    case 'cheat': screen = <Cheat id={route.id} />; break
    case 'me': screen = <Profile {...props} />; break
    case 'settings': screen = <Settings {...props} />; break
    default: screen = <MapScreen {...props} />
  }
  return (
    <>
      {screen}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  )
}
