import { useRef } from 'react'
import type { TerminalApi } from './Terminal'
import { useKeepKeyboard } from './keepKeyboard'

/** Keys that are awkward on a phone keyboard. A tap never takes focus from the input, so the keyboard stays open. */
const KEYS: { label: React.ReactNode; title: string; act: (t: TerminalApi) => void; wide?: boolean }[] = [
  { label: 'Tab', title: 'Дописать имя', act: t => t.key('tab'), wide: true },
  { label: <svg viewBox="0 0 24 24" className="qk__ico" aria-hidden><path d="M12 19V5M6 11l6-6 6 6" /></svg>, title: 'Прошлая команда', act: t => t.key('up') },
  { label: <svg viewBox="0 0 24 24" className="qk__ico" aria-hidden><path d="M12 5v14M6 13l6 6 6-6" /></svg>, title: 'Следующая команда', act: t => t.key('down') },
  { label: '\\', title: 'Обратная косая', act: t => t.insert('\\') },
  { label: '..', title: 'На уровень выше', act: t => t.insert('..') },
  { label: '/', title: 'Ключ', act: t => t.insert('/') },
  { label: ':', title: 'Двоеточие', act: t => t.insert(':') },
  { label: '*', title: 'Любые символы', act: t => t.insert('*') },
  { label: '?', title: 'Один символ', act: t => t.insert('?') },
  { label: '>', title: 'В файл', act: t => t.insert('>') },
  { label: '|', title: 'Конвейер', act: t => t.insert('|') },
  { label: '&', title: 'И', act: t => t.insert('&') },
  { label: '%', title: 'Переменная', act: t => t.insert('%') },
  { label: '"', title: 'Кавычки', act: t => t.insert('"') },
  { label: '^', title: 'Экранирование', act: t => t.insert('^') },
  { label: <svg viewBox="0 0 24 24" className="qk__ico" aria-hidden><path d="M19 12H5M11 6l-6 6 6 6" /></svg>, title: 'Курсор влево', act: t => t.key('left') },
  { label: <svg viewBox="0 0 24 24" className="qk__ico" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>, title: 'Курсор вправо', act: t => t.key('right') }
]

export function QuickKeys({ api }: { api: React.RefObject<TerminalApi | null> }) {
  const root = useRef<HTMLDivElement>(null)
  useKeepKeyboard(root, i => { if (api.current) KEYS[i]?.act(api.current) })
  return (
    <div className="qk" role="toolbar" aria-label="Быстрые клавиши" ref={root}>
      {KEYS.map((k, i) => (
        <button
          key={k.title}
          type="button"
          className={k.wide ? 'qk__k qk__k--wide' : 'qk__k'}
          title={k.title}
          aria-label={k.title}
          data-key={i}
          tabIndex={-1}
        >
          {k.label}
        </button>
      ))}
    </div>
  )
}
