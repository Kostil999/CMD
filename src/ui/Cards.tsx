import { useState } from 'react'
import { CARDS, WORLDS } from '../content'
import { ALL_COMMANDS } from '../engine'
import type { Progress } from '../game'
import { t } from '../i18n'

const WORLD_THEME: Record<string, string> = Object.fromEntries(WORLDS.map(w => [w.id, w.theme]))
const WORLD_NAME: Record<string, string> = Object.fromEntries(WORLDS.map(w => [w.id, w.title]))

/** A card turns gold when every mission of its world has three stars. */
export function cardState(p: Progress, name: string, world: string): 'locked' | 'open' | 'gold' {
  if (!p.deck.includes(name)) return 'locked'
  const w = WORLDS.find(x => x.id === world)
  if (w && w.missions.length && w.missions.every(m => (p.missions[m.id] ?? 0) === 3)) return 'gold'
  return 'open'
}

export function Collection({ progress }: { progress: Progress }) {
  const [open, setOpen] = useState<string | null>(null)
  const got = CARDS.filter(c => cardState(progress, c.name, c.world) !== 'locked').length
  const gold = CARDS.filter(c => cardState(progress, c.name, c.world) === 'gold').length
  return (
    <>
      <p className="refhead__sub">{t('Собрано карточек:')} <b>{got}</b> {t('из {0}, золотых:', CARDS.length)} <b>{gold}</b>{t('. Карточка открывается, когда ты впервые без ошибки выполнишь команду. Золотой она становится, когда все задачи ее мира пройдены на три звезды.')}</p>
      <ul className="cards">
        {CARDS.map(c => {
          const st = cardState(progress, c.name, c.world)
          const def = ALL_COMMANDS.find(d => d.names.includes(c.name))
          const isOpen = open === c.name && st !== 'locked'
          return (
            <li key={c.name} className={`kcard kcard--${st} theme-${WORLD_THEME[c.world] ?? 'terminal'}`}>
              <button type="button" className="kcard__face" onClick={() => setOpen(isOpen ? null : c.name)} aria-expanded={isOpen} disabled={st === 'locked'}>
                <span className="kcard__world">{WORLD_NAME[c.world] ?? t('Скоро')}</span>
                <span className="kcard__name">{st === 'locked' ? '???' : c.name}</span>
                <span className="kcard__sum">{st === 'locked' ? t('Еще не открыта') : def && t(def.summary)}</span>
              </button>
              {isOpen && (
                <div className="kcard__back">
                  {c.examples.map(([cmd, what]) => (
                    <div key={cmd} className="kcard__ex"><code>{cmd}</code><span>{what}</span></div>
                  ))}
                  {c.tip && <p className="kcard__tip">{c.tip}</p>}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
