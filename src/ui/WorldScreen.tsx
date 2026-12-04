import { WORLDS } from '../content'
import { lessonDone, lessonUnlocked, worldLessonsDone, worldUnlocked, worldStars } from '../game'
import { BackBar, Stars, type ScreenProps } from './common'
import { themeOf } from './themes'

export function WorldScreen({ id, progress }: ScreenProps & { id: string }) {
  const index = WORLDS.findIndex(w => w.id === id)
  const w = WORLDS[index]
  if (!w || !worldUnlocked(progress, WORLDS, index)) {
    return (
      <div className="page"><BackBar to="#/" title="Мир закрыт" /><p className="empty">Этот мир пока закрыт. Пройди испытание предыдущего мира.</p></div>
    )
  }
  const missionsOpen = worldLessonsDone(progress, w)
  const st = worldStars(progress, w)
  return (
    <div className={`page page--world theme-${w.theme}`}>
      <BackBar to="#/" title={`Мир ${index + 1}`} />
      <section className="wintro">
        <div className="wintro__glyph" aria-hidden>{w.glyph}</div>
        <h1 className="wintro__title">{w.title}</h1>
        <p className="wintro__tag">{w.tagline}</p>
        <p className="wintro__era">{themeOf(w.theme).era}</p>
        <a className="ghost wintro__cheat" href={`#/cheat/${w.id}`}>Шпаргалка мира</a>
      </section>

      <h2 className="sect">Обучение</h2>
      <ol className="path">
        {w.lessons.map((l, i) => {
          const done = lessonDone(progress, w, l.id)
          const open = lessonUnlocked(progress, w, i)
          const steps = progress.lessons[l.id] ?? 0
          const cls = done ? 'path__item path__item--done' : open ? 'path__item path__item--open' : 'path__item path__item--locked'
          const inner = (
            <>
              <span className="path__node" aria-hidden>{done ? <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg> : i + 1}</span>
              <span className="path__body">
                <span className="path__title">{l.title}</span>
                <span className="path__chips">{l.teaches.map(t => <code key={t}>{t}</code>)}</span>
                {!done && open && steps > 0 && <span className="path__partial">пройдено шагов: {steps} из {l.steps.length}</span>}
              </span>
            </>
          )
          return <li key={l.id} className={cls}>{open ? <a href={`#/l/${l.id}`}>{inner}</a> : <div>{inner}</div>}</li>
        })}
      </ol>

      <h2 className="sect">
        Испытание
        <span className="sect__aside"><Stars n={Math.round((st.got / Math.max(1, st.max)) * 3)} /> {st.got} из {st.max}</span>
      </h2>
      {!missionsOpen && <p className="note">Задачи откроются, когда пройдешь все уроки мира. В них нет пошаговых подсказок: только цель.</p>}
      <ul className="missions">
        {w.missions.map(m => {
          const best = progress.missions[m.id] ?? 0
          const inner = (
            <>
              <span className="mcard__title">{m.title}</span>
              <span className="mcard__story">{m.story}</span>
              <span className="mcard__foot"><Stars n={best} /><span>норма: {m.par} {m.par === 1 ? 'команда' : m.par < 5 ? 'команды' : 'команд'}</span></span>
            </>
          )
          return (
            <li key={m.id} className={missionsOpen ? 'mcard' : 'mcard mcard--locked'}>
              {missionsOpen ? <a href={`#/m/${m.id}`}>{inner}</a> : <div>{inner}</div>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
