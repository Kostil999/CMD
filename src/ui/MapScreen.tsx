import { useEffect, useState } from 'react'
import { WORLDS } from '../content'
import { lessonDone, worldStars, worldUnlocked, worldComplete, dayKey } from '../game'
import { BottomNav, RankBadge, Streak, Stars, type ScreenProps } from './common'
import { themeOf } from './themes'

function nextStep(p: ScreenProps['progress']): { href: string; label: string; world: string } | null {
  for (let i = 0; i < WORLDS.length; i++) {
    const w = WORLDS[i]
    if (w.soon || !worldUnlocked(p, WORLDS, i)) continue
    const l = w.lessons.find(x => !lessonDone(p, w, x.id))
    if (l) return { href: `#/l/${l.id}`, label: l.title, world: w.title }
    const m = w.missions.find(x => !(p.missions[x.id] > 0))
    if (m) return { href: `#/m/${m.id}`, label: `Испытание: ${m.title}`, world: w.title }
  }
  return null
}

function useTyped(text: string, speed = 70): string {
  const [n, setN] = useState(() => (sessionStorage.getItem('typed') ? text.length : 0))
  useEffect(() => {
    if (n >= text.length) { sessionStorage.setItem('typed', '1'); return }
    const t = setTimeout(() => setN(n + 1), n === 0 ? 400 : speed)
    return () => clearTimeout(t)
  }, [n, text, speed])
  return text.slice(0, n)
}

export function MapScreen({ progress }: ScreenProps) {
  const typed = useTyped('cmd /учись')
  const next = nextStep(progress)
  return (
    <div className="page page--map">
      <header className="hero">
        <div className="hero__top">
          <RankBadge xp={progress.xp} />
          <Streak days={progress.days} />
        </div>
        <h1 className="hero__title" aria-label="cmd /учись">
          <span className="hero__prompt">C:\&gt;</span>
          <span className="hero__typed">{typed}</span>
          <span className="hero__cursor" aria-hidden />
        </h1>
        <p className="hero__sub">Тренажёр командной строки Windows. Каждый мир сначала учит, потом проверяет испытанием.</p>
        <div className="hero__actions">
        {next && (
          <a className="cta" href={next.href}>
            <span className="cta__small">{progress.xp ? 'Продолжить' : 'Начать'}: {next.world}</span>
            <span className="cta__big">{next.label}</span>
          </a>
        )}
        {progress.xp > 0 && (
          <a className={progress.dailyDone === dayKey(new Date()) ? 'daily daily--done' : 'daily'} href="#/drill/daily">
            <span className="daily__k">Задача дня</span>
            <span className="daily__v">{progress.dailyDone === dayKey(new Date()) ? 'Решена' : '+50 XP'}</span>
          </a>
        )}
        </div>
      </header>

      <ol className="worlds">
        {WORLDS.map((w, i) => {
          const unlocked = worldUnlocked(progress, WORLDS, i)
          const done = w.lessons.filter(l => lessonDone(progress, w, l.id)).length
          const st = worldStars(progress, w)
          const complete = worldComplete(progress, w)
          const th = themeOf(w.theme)
          const state = w.soon ? 'soon' : unlocked ? (complete ? 'done' : 'open') : 'locked'
          const body = (
            <>
              <div className="wcard__screen">
                <span className="wcard__glyph">{w.glyph}</span>
                <span className="wcard__era">{th.era}</span>
              </div>
              <div className="wcard__info">
                <span className="wcard__num">Мир {i + 1}</span>
                <h2 className="wcard__title">{w.title}</h2>
                <p className="wcard__tag">{w.tagline}</p>
                {state === 'soon' && <p className="wcard__state">В разработке</p>}
                {state === 'locked' && <p className="wcard__state">Открывается после испытания мира {i}</p>}
                {(state === 'open' || state === 'done') && (
                  <div className="wcard__meta">
                    <span className="meter" aria-label={`Уроков пройдено ${done} из ${w.lessons.length}`}>
                      <span style={{ width: `${(done / w.lessons.length) * 100}%` }} />
                    </span>
                    <span>{done}/{w.lessons.length} уроков</span>
                    <Stars n={Math.round((st.got / Math.max(1, st.max)) * 3)} />
                    <span>{st.got}/{st.max}</span>
                  </div>
                )}
              </div>
            </>
          )
          return (
            <li key={w.id} className={`wcard wcard--${state} theme-${w.theme}`}>
              {unlocked && !w.soon ? <a href={`#/w/${w.id}`} className="wcard__link">{body}</a> : <div className="wcard__link">{body}</div>}
            </li>
          )
        })}
      </ol>
      <BottomNav active="map" />
    </div>
  )
}
