import { CARDS, SYNTAX, WORLDS } from '../content'
import { BackBar } from './common'
import { t } from '../i18n'

/** One printable page with everything a world teaches. */
export function Cheat({ id }: { id: string }) {
  const w = WORLDS.find(x => x.id === id)
  if (!w) return <div className="page"><BackBar to="#/" title={t('Не найдено')} /></div>
  const cards = CARDS.filter(c => c.world === id)
  const syntax = SYNTAX[id] ?? []
  return (
    <div className="page page--cheat">
      <BackBar to={`#/w/${id}`} title={t('Шпаргалка')}>
        <button type="button" className="ghost" onClick={() => print()}>{t('Печать или PDF')}</button>
      </BackBar>
      <article className="cheat">
        <header className="cheat__head">
          <span className="cheat__glyph">{w.glyph}</span>
          <div>
            <h1 className="cheat__title">{w.title}</h1>
            <p className="cheat__tag">{w.tagline}</p>
          </div>
        </header>
        <section className="cheat__cols">
          {cards.map(c => (
            <div key={c.name} className="cheat__block">
              <h2 className="cheat__cmd">{c.name}</h2>
              <table className="cheat__table">
                <tbody>
                  {c.examples.map(([cmd, what]) => (
                    <tr key={cmd}><td><code>{cmd}</code></td><td>{what}</td></tr>
                  ))}
                </tbody>
              </table>
              {c.tip && <p className="cheat__tip">{c.tip}</p>}
            </div>
          ))}
          {syntax.length > 0 && (
            <div className="cheat__block">
              <h2 className="cheat__cmd">{t('Синтаксис и клавиши')}</h2>
              <table className="cheat__table">
                <tbody>
                  {syntax.map(([k, v]) => <tr key={k}><td><code>{k}</code></td><td>{v}</td></tr>)}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <footer className="cheat__foot">{t('CMD тренажёр, kostil999.github.io/CMD. Справка по любой команде: команда /?')}</footer>
      </article>
    </div>
  )
}
