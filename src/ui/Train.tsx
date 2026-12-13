import { WORLDS, TRAIN_SETS } from '../content'
import { dailyDrill, dayKey, reviewSet, worldComplete, hardDrills, availableDrills, DAILY_XP, SPEED_SECONDS, MARATHON_LIVES, HARD_XP, HARD_SET } from '../game'
import { BottomNav, Stars, type ScreenProps } from './common'
import { t } from '../i18n'

export function Train({ progress }: ScreenProps) {
  const today = dayKey(new Date())
  const daily = dailyDrill(progress, today)
  const dailyDone = progress.dailyDone === today
  const review = reviewSet(progress, today)
  const hardCount = hardDrills(progress).length
  const marathonLen = availableDrills(progress).length + hardCount
  return (
    <div className="page page--train">
      <header className="trhead">
        <h1 className="trhead__title">{t('Тренировка')}</h1>
        <p className="trhead__sub">{t('Короткие подходы, чтобы команды не забывались. Все задания берутся из того, что ты уже умеешь.')}</p>
      </header>

      <div className="tgrid">
        <a href="#/drill/daily" className={dailyDone ? 'tcard tcard--daily tcard--done' : 'tcard tcard--daily'}>
          <span className="tcard__kicker">{t('Задача дня')}</span>
          <span className="tcard__title">{dailyDone ? t('Решена, приходи завтра') : daily.task}</span>
          <span className="tcard__foot">{dailyDone ? t('Новая задача появится в полночь') : t('+{0} XP и день в серию', DAILY_XP)}</span>
        </a>
        <a href="#/drill/review" className="tcard tcard--review">
          <span className="tcard__kicker">{t('Повторение')}</span>
          <span className="tcard__title">{review.stale ? t('Пора освежить: {0}', review.drills.map(d => d.cmd).filter((v, i, a) => a.indexOf(v) === i).join(', ')) : t('Все команды свежие')}</span>
          <span className="tcard__foot">{review.stale ? t('{0} упражнений', review.drills.length) : t('Можно повторить самые давние')}</span>
        </a>
        <a href="#/drill/speed" className="tcard tcard--speed">
          <span className="tcard__kicker">{t('На скорость')}</span>
          <span className="tcard__title">{t('Сколько задач успеешь за {0} секунд?', SPEED_SECONDS)}</span>
          <span className="tcard__foot">{t('Рекорд: {0}', progress.speedBest)}</span>
        </a>
        <a href="#/drill/marathon" className="tcard tcard--marathon">
          <span className="tcard__kicker">{t('Марафон')}</span>
          <span className="tcard__title">{t('Все известные задачи подряд, {0} жизни на всю дистанцию', MARATHON_LIVES)}</span>
          <span className="tcard__foot">{t('Задач в забеге: {0}. Рекорд: {1}', marathonLen, progress.marathonBest)}</span>
        </a>
        {hardCount > 0
          ? (
            <a href="#/drill/hard" className="tcard tcard--hard">
              <span className="tcard__kicker">{t('Без страховки')}</span>
              <span className="tcard__title">{t('Сложные упражнения: несколько команд, конвейеры, циклы, подстроки')}</span>
              <span className="tcard__foot">{t('{0} задач, +{1} XP за каждую. Открыто {2}', Math.min(HARD_SET, hardCount), HARD_XP, hardCount)}</span>
            </a>
          )
          : (
            <div className="tcard tcard--hard tcard--done">
              <span className="tcard__kicker">{t('Без страховки')}</span>
              <span className="tcard__title">{t('Сложные упражнения')}</span>
              <span className="tcard__foot">{t('Откроются, когда освоишь циклы, robocopy и сетевые команды')}</span>
            </div>
          )}
      </div>

      {TRAIN_SETS.map(set => (
      <section key={set.id} className={`stories theme-${set.theme}`}>
        <h2 className="stories__title">{set.title}</h2>
        <p className="stories__tag">{set.tagline}</p>
        <ul className="stories__list">
          {set.missions.map(m => {
            const need = WORLDS.find(w => w.id === m.requires)
            const open = !need || worldComplete(progress, need)
            const best = progress.missions[m.id] ?? 0
            const inner = (
              <>
                <span className="story__title">{m.title}</span>
                <span className="story__text">{open ? m.story.split('. ')[0] + '.' : t('Откроется после мира {0}', need?.title)}</span>
                <span className="story__foot"><Stars n={best} /></span>
              </>
            )
            return <li key={m.id} className={open ? 'story' : 'story story--locked'}>{open ? <a href={`#/m/${m.id}`}>{inner}</a> : <div>{inner}</div>}</li>
          })}
        </ul>
      </section>
      ))}
      <BottomNav active="train" />
    </div>
  )
}
