import { useEffect, useState, type ReactNode } from 'react'
import { CARDS, SYNTAX, WHY, WORLDS, type World } from '../content'
import { inline } from './Rich'
import { themeOf } from './themes'
import { t } from '../i18n'

/** Labels in the voice of each era. */
const WHY_KICKER: Record<string, string> = {
  win95: t('Справка Windows 95'),
  neon: t('досье // net://localhost'),
  terminal: t('Windows Terminal: заметка'),
  admin: t('Брифинг администратора')
}
const CMD_KICKER: Record<string, string> = {
  norton: 'Norton Guide',
  amber: 'AMBER-80 MANUAL',
  phosphor: 'P1 REFERENCE',
  win95: t('Справка MS-DOS'),
  neon: 'cmd.list // net://localhost',
  terminal: t('Windows Terminal: команды'),
  admin: t('Набор администратора')
}

function Sheet({ theme, kicker, title, onClose, children }: { theme: string; kicker: string; title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className={`win sheet theme-${theme}`} role="dialog" aria-modal="true" aria-label={title} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="win__card sheet__card">
        <header className="sheet__bar">
          <span className="sheet__frame">{themeOf(theme).frame}</span>
          <button type="button" className="sheet__x" onClick={onClose} aria-label={t('Закрыть')}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>
        <div className="sheet__body">
          <p className="win__kicker">{kicker}</p>
          <h2 className="sheet__title">{title}</h2>
          {children}
        </div>
        <button type="button" className="btn btn--go sheet__ok" onClick={onClose}>{t('Понятно')}</button>
      </div>
    </div>
  )
}

/** All commands of a world, with ready examples, plus its syntax and keys. */
export function CommandsSheet({ world, current, onClose }: { world: World; current?: string[]; onClose: () => void }) {
  const cards = CARDS.filter(c => c.world === world.id)
  const syntax = SYNTAX[world.id] ?? []
  const now = new Set((current ?? []).map(t => t.split(/\s+/)[0].toLowerCase()))
  return (
    <Sheet theme={world.theme} kicker={CMD_KICKER[world.theme] ?? t('Команды мира')} title={t('Команды мира {0}: {1}', WORLDS.indexOf(world) + 1, world.title)} onClose={onClose}>
      <div className="sheet__cmds">
        {cards.map(c => (
          <section key={c.name} className={now.has(c.name) ? 'scmd scmd--now' : 'scmd'}>
            <h3 className="scmd__name">{c.name}{now.has(c.name) && <span className="scmd__tag">{t('этот урок')}</span>}</h3>
            {c.examples.map(([cmd, what]) => (
              <div key={cmd} className="scmd__ex"><code>{cmd}</code><span>{what}</span></div>
            ))}
            {c.tip && <p className="scmd__tip">{c.tip}</p>}
          </section>
        ))}
        {syntax.length > 0 && (
          <section className="scmd">
            <h3 className="scmd__name">{t('Синтаксис и клавиши')}</h3>
            {syntax.map(([k, v]) => <div key={k} className="scmd__ex"><code>{k}</code><span>{v}</span></div>)}
          </section>
        )}
        {!cards.length && !syntax.length && <p>{t('В этом мире пока нет карточек.')}</p>}
      </div>
    </Sheet>
  )
}

/** What the lesson's topic is for and where it is used in real life. */
export function WhySheet({ world, lessonId, title, onClose }: { world: World; lessonId: string; title: string; onClose: () => void }) {
  const y = WHY[lessonId]
  if (!y) return null
  return (
    <Sheet theme={world.theme} kicker={WHY_KICKER[world.theme] ?? t('Зачем это нужно')} title={title} onClose={onClose}>
      <div className="why">
        <h3 className="why__h">{t('Для чего это')}</h3>
        <p>{inline(y.what)}</p>
        <h3 className="why__h">{t('Где это используют на самом деле')}</h3>
        <p className="why__real">{inline(y.real)}</p>
      </div>
    </Sheet>
  )
}

/** Buttons for the top bar of lessons and world missions. */
export function useWorldSheets(world: World | undefined, lesson?: { id: string; title: string; teaches: string[] }) {
  const [open, setOpen] = useState<'cmds' | 'why' | null>(null)
  if (!world || !WORLDS.includes(world)) return { buttons: null, sheet: null }
  const hasWhy = !!lesson && !!WHY[lesson.id]
  const close = () => setOpen(null)
  const buttons = (
    <>
      <button type="button" className="ghost ghost--sm" onClick={() => setOpen('cmds')} title={t('Команды этого мира')}>{t('Команды')}</button>
      {hasWhy && <button type="button" className="ghost ghost--sm" onClick={() => setOpen('why')} title={t('Зачем это нужно и где используют')}>{t('Зачем?')}</button>}
    </>
  )
  const sheet = open === 'cmds'
    ? <CommandsSheet world={world} current={lesson?.teaches} onClose={close} />
    : open === 'why' && lesson
      ? <WhySheet world={world} lessonId={lesson.id} title={lesson.title} onClose={close} />
      : null
  return { buttons, sheet }
}
