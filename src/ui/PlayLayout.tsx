import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BackBar } from './common'
import { inline } from './Rich'
import { t } from '../i18n'

/** On phones: while the terminal input or the notepad has focus (keyboard open) the full lesson text
 *  folds into a thin task strip, so the typed line is always visible. */
function useTyping(root: React.RefObject<HTMLDivElement | null>): boolean {
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    const el = root.current
    if (!el) return
    const small = () => matchMedia('(pointer: coarse)').matches || innerWidth < 820
    const isInput = (n: EventTarget | null) => n instanceof HTMLElement && n.matches('.term__input textarea, .editor__area')
    const onIn = (e: FocusEvent) => { if (isInput(e.target) && small()) setTyping(true) }
    const onOut = () => {
      // wait: focus may jump straight back to the input (quick keys, "Дальше")
      setTimeout(() => { if (!isInput(document.activeElement)) setTyping(false) }, 120)
    }
    el.addEventListener('focusin', onIn)
    el.addEventListener('focusout', onOut)
    return () => { el.removeEventListener('focusin', onIn); el.removeEventListener('focusout', onOut) }
  }, [root])
  return typing
}

export function PlayLayout({ theme, back, title, extra, panel, mini, term, panelOpen, setPanelOpen }: {
  theme: string; back: string; title: string; extra?: ReactNode
  panel: ReactNode
  /** Compact task shown instead of the full text while typing on a phone */
  mini: ReactNode
  term: ReactNode
  panelOpen: boolean; setPanelOpen: (v: boolean) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const typing = useTyping(root)
  return (
    <div ref={root} className={`play theme-${theme}${typing ? ' play--typing' : ''}`}>
      <BackBar to={back} title={title}>{extra}</BackBar>
      <div className="play__body">
        <aside className={panelOpen ? 'brief' : 'brief brief--folded'}>
          <button type="button" className="brief__fold" onClick={() => setPanelOpen(!panelOpen)} aria-expanded={panelOpen}>
            {panelOpen ? t('Свернуть задание') : t('Показать задание')}
          </button>
          <div className="brief__inner">{panel}</div>
          <div className="brief__mini">{mini}</div>
        </aside>
        <div className="play__term">{term}</div>
      </div>
    </div>
  )
}

/** Thin task strip. Buttons keep the keyboard open (no focus change on touch). */
export function MiniTask({ label, text, hint, hintNote, hintVisible, done, onNext, nextLabel = t('Дальше'), aside }: {
  label: string
  text: string
  hint?: string
  /** Short line above the hint: where to type it */
  hintNote?: string
  /** Show the hint right away, without a toggle (missions: hints are opened one by one) */
  hintVisible?: boolean
  done?: boolean
  onNext?: () => void
  nextLabel?: string
  aside?: ReactNode
}) {
  const [showHint, setShowHint] = useState(false)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => { setShowHint(false); setExpanded(false) }, [text])
  const keep = (e: React.PointerEvent) => { if (e.pointerType !== 'mouse') e.preventDefault() }
  return (
    <div className={done ? 'mini mini--done' : 'mini'}>
      <div className="mini__row">
        <span className="mini__label">{label}</span>
        {aside}
        {hint && !done && !hintVisible && (
          <button type="button" className="mini__btn" onPointerDown={keep} onClick={() => setShowHint(v => !v)} aria-expanded={showHint}>
            {showHint ? t('Скрыть') : t('Подсказка')}
          </button>
        )}
        {done && onNext && (
          <button type="button" className="mini__btn mini__btn--go" onPointerDown={keep} onClick={onNext}>{nextLabel}</button>
        )}
      </div>
      <p className={expanded ? 'mini__text mini__text--open' : 'mini__text'} onPointerDown={keep} onClick={() => setExpanded(v => !v)}>
        {inline(text)}
      </p>
      {(showHint || hintVisible) && hint && hintNote && <span className="mini__hintnote">{hintNote}</span>}
      {(showHint || hintVisible) && hint && <pre className="mini__hint">{hint}</pre>}
    </div>
  )
}
