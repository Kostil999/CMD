import { ACHIEVEMENTS, rankFor, RANKS, streak } from '../game'
import { BottomNav, RankBadge, plural, type ScreenProps } from './common'
import { t } from '../i18n'

export function Profile({ progress }: ScreenProps) {
  const s = progress.stats
  const r = rankFor(progress.xp)
  const got = ACHIEVEMENTS.filter(a => progress.achievements.includes(a.id)).length
  const stats: [string, string | number][] = [
    [t('Опыт'), progress.xp],
    [t('Серия дней'), `${streak(progress.days)} ${plural(streak(progress.days), ['день', 'дня', 'дней'], ['Tag', 'Tage'], ['day', 'days'])}`],
    [t('Всего дней занятий'), progress.days.length],
    [t('Команд выполнено'), s.lines],
    [t('Освоено разных команд'), progress.deck.length],
    [t('Запущено скриптов'), s.bats],
    [t('Ошибок разобрано'), s.errors],
    [t('Задач дня решено'), s.daily],
    [t('Упражнений на повторение'), s.review],
    [t('Рекорд на скорость'), progress.speedBest],
    [t('Сюжетных задач'), s.stories]
  ]
  return (
    <div className="page page--profile">
      <header className="profhead">
        <h1 className="profhead__title">{t('Профиль')}</h1>
        <a href="#/settings" className="ghost">{t('Настройки')}</a>
      </header>
      <RankBadge xp={progress.xp} />
      <p className="note ranks">
        {t('Звания:')} {RANKS.map((x, i) => <span key={x.title} className={i + 1 <= r.level ? 'ranks__on' : ''}>{t(x.title)} ({x.xp})</span>)}
      </p>

      <h2 className="sect">{t('Достижения')} <span className="sect__aside">{t('{0} из {1}', got, ACHIEVEMENTS.length)}</span></h2>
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

      <h2 className="sect">{t('Статистика')}</h2>
      <dl className="statlist">
        {stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <BottomNav active="me" />
    </div>
  )
}
