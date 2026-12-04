import { useEffect, useState } from 'react'
import { WORLDS } from '../content'
import { rankFor } from '../game'
import { useProgress } from './store'
import { MapScreen } from './MapScreen'
import { WorldScreen } from './WorldScreen'
import { LessonScreen, MissionScreen } from './Play'
import { Sandbox } from './Sandbox'
import { Reference } from './Reference'
import { setSound } from './sound'

export type Route =
  | { name: 'map' }
  | { name: 'world'; id: string }
  | { name: 'lesson'; id: string }
  | { name: 'mission'; id: string }
  | { name: 'sandbox'; cmd?: string }
  | { name: 'ref' }

export function parseHash(h: string): Route {
  const [, a, b] = h.replace(/^#/, '').split('/')
  if (a === 'w' && b) return { name: 'world', id: b }
  if (a === 'l' && b) return { name: 'lesson', id: b }
  if (a === 'm' && b) return { name: 'mission', id: b }
  if (a === 'sandbox') return { name: 'sandbox', cmd: b ? decodeURIComponent(b) : undefined }
  if (a === 'ref') return { name: 'ref' }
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
  for (const w of WORLDS) {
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
    const on = () => { setRoute(parseHash(location.hash)); window.scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])

  useEffect(() => { setSound(progress.settings.sound) }, [progress.settings.sound])
  useEffect(() => {
    document.documentElement.style.setProperty('--font-scale', String(progress.settings.fontScale))
    document.documentElement.classList.toggle('reduce-motion', progress.settings.reducedMotion)
  }, [progress.settings])

  useEffect(() => {
    const r = rankFor(progress.xp)
    if (r.level > prevRank) {
      setToast(`Новое звание: ${r.title}`)
      setTimeout(() => setToast(null), 3500)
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
    case 'ref': screen = <Reference {...props} />; break
    default: screen = <MapScreen {...props} />
  }
  return (
    <>
      {screen}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  )
}
