import { ACHIEVEMENTS, rankFor, RANKS, streak } from '../game'
import { BottomNav, RankBadge, plural, type ScreenProps } from './common'

export function Profile({ progress }: ScreenProps) {
  const s = progress.stats
  const r = rankFor(progress.xp)
  const got = ACHIEVEMENTS.filter(a => progress.achievements.includes(a.id)).length
  const stats: [string, string | number][] = [
    ['Опыт', progress.xp],
    ['Серия дней', `${streak(progress.days)} ${plural(streak(progress.days), 'день', 'дня', 'дней')}`],
    ['Всего дней занятий', progress.days.length],
    ['Команд выполнено', s.lines],
    ['Освоено разных команд', progress.deck.length],
    ['Запущено скриптов', s.bats],
    ['Ошибок разобрано', s.errors],
    ['Задач дня решено', s.daily],
    ['Упражнений на повторение', s.review],
    ['Рекорд на скорость', progress.speedBest],
    ['Сюжетных задач', s.stories]
  ]
  return (
    <div className="page page--profile">
      <header className="profhead">
        <h1 className="profhead__title">Профиль</h1>
        <a href="#/settings" className="ghost">Настройки</a>
      </header>
      <RankBadge xp={progress.xp} />
      <p className="note ranks">
        Звания: {RANKS.map((x, i) => <span key={x.title} className={i + 1 <= r.level ? 'ranks__on' : ''}>{x.title} ({x.xp})</span>)}
      </p>

      <h2 className="sect">Достижения <span className="sect__aside">{got} из {ACHIEVEMENTS.length}</span></h2>
      <ul className="badges">
        {ACHIEVEMENTS.map(a => {
          const on = progress.achievements.includes(a.id)
          return (
            <li key={a.id} className={on ? 'badge badge--on' : 'badge'}>
              <span className="badge__glyph" aria-hidden>{a.glyph}</span>
              <span className="badge__title">{a.title}</span>
              <span className="badge__desc">{a.desc}</span>
            </li>
          )
        })}
      </ul>

      <h2 className="sect">Статистика</h2>
      <dl className="statlist">
        {stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <BottomNav active="me" />
    </div>
  )
}
