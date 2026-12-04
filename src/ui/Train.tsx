import { WORLDS, stories } from '../content'
import { dailyDrill, dayKey, reviewSet, worldComplete, DAILY_XP, SPEED_SECONDS } from '../game'
import { BottomNav, Stars, type ScreenProps } from './common'

export function Train({ progress }: ScreenProps) {
  const today = dayKey(new Date())
  const daily = dailyDrill(progress, today)
  const dailyDone = progress.dailyDone === today
  const review = reviewSet(progress, today)
  return (
    <div className="page page--train">
      <header className="trhead">
        <h1 className="trhead__title">Тренировка</h1>
        <p className="trhead__sub">Короткие подходы, чтобы команды не забывались. Все задания берутся из того, что ты уже умеешь.</p>
      </header>

      <div className="tgrid">
        <a href="#/drill/daily" className={dailyDone ? 'tcard tcard--daily tcard--done' : 'tcard tcard--daily'}>
          <span className="tcard__kicker">Задача дня</span>
          <span className="tcard__title">{dailyDone ? 'Решена, приходи завтра' : daily.task}</span>
          <span className="tcard__foot">{dailyDone ? 'Новая задача появится в полночь' : `+${DAILY_XP} XP и день в серию`}</span>
        </a>
        <a href="#/drill/review" className="tcard tcard--review">
          <span className="tcard__kicker">Повторение</span>
          <span className="tcard__title">{review.stale ? `Пора освежить: ${review.drills.map(d => d.cmd).filter((v, i, a) => a.indexOf(v) === i).join(', ')}` : 'Все команды свежие'}</span>
          <span className="tcard__foot">{review.stale ? `${review.drills.length} упражнений` : 'Можно повторить самые давние'}</span>
        </a>
        <a href="#/drill/speed" className="tcard tcard--speed">
          <span className="tcard__kicker">На скорость</span>
          <span className="tcard__title">Сколько задач успеешь за {SPEED_SECONDS} секунд?</span>
          <span className="tcard__foot">Рекорд: {progress.speedBest}</span>
        </a>
      </div>

      <section className={`stories theme-${stories.theme}`}>
        <h2 className="stories__title">{stories.title}</h2>
        <p className="stories__tag">{stories.tagline}</p>
        <ul className="stories__list">
          {stories.missions.map(m => {
            const need = WORLDS.find(w => w.id === m.requires)
            const open = !need || worldComplete(progress, need)
            const best = progress.missions[m.id] ?? 0
            const inner = (
              <>
                <span className="story__title">{m.title}</span>
                <span className="story__text">{open ? m.story.split('. ')[0] + '.' : `Откроется после мира ${need?.title}`}</span>
                <span className="story__foot"><Stars n={best} /></span>
              </>
            )
            return <li key={m.id} className={open ? 'story' : 'story story--locked'}>{open ? <a href={`#/m/${m.id}`}>{inner}</a> : <div>{inner}</div>}</li>
          })}
        </ul>
      </section>
      <BottomNav active="train" />
    </div>
  )
}
