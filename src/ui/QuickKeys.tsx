import { useRef } from 'react'
import type { TerminalApi } from './Terminal'
import { useKeepKeyboard } from './keepKeyboard'
import { t } from '../i18n'

/** Keys that are awkward on a phone keyboard. A tap never takes focus from the input, so the keyboard stays open. */
const KEYS: { label: React.ReactNode; title: string; act: (t: TerminalApi) => void; wide?: boolean }[] = [
  { label: 'Tab', title: t('Дописать имя'), act: t => t.key('tab'), wide: true },
  { label: <svg viewBox="0 0 24 24" className="qk__ico" aria-hidden><path d="M12 19V5M6 11l6-6 6 6" /></svg>, title: t('Прошлая команда'), act: t => t.key('up') },
  { label: <svg viewBox="0 0 24 24" className="qk__ico" aria-hidden><path d="M12 5v14M6 13l6 6 6-6" /></svg>, title: t('Следующая команда'), act: t => t.key('down') },
  { label: '\\', title: t('Обратная косая'), act: t => t.insert('\\') },
  { label: '..', title: t('На уровень выше'), act: t => t.insert('..') },
  { label: '/', title: t('Ключ'), act: t => t.insert('/') },
  { label: ':', title: t('Двоеточие'), act: t => t.insert(':') },
  { label: '*', title: t('Любые символы'), act: t => t.insert('*') },
  { label: '?', title: t('Один символ'), act: t => t.insert('?') },
  { label: '>', title: t('В файл'), act: t => t.insert('>') },
  { label: '|', title: t('Конвейер'), act: t => t.insert('|') },
  { label: '&', title: t('И'), act: t => t.insert('&') },
  { label: '%', title: t('Переменная'), act: t => t.insert('%') },
  { label: '"', title: t('Кавычки'), act: t => t.insert('"') },
  { label: '^', title: t('Экранирование'), act: t => t.insert('^') },
  { label: <svg viewBox="0 0 24 24" className="qk__ico" aria-hidden><path d="M19 12H5M11 6l-6 6 6 6" /></svg>, title: t('Курсор влево'), act: t => t.key('left') },
  { label: <svg viewBox="0 0 24 24" className="qk__ico" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>, title: t('Курсор вправо'), act: t => t.key('right') }
]

export function QuickKeys({ api }: { api: React.RefObject<TerminalApi | null> }) {
  const root = useRef<HTMLDivElement>(null)
  useKeepKeyboard(root, i => { if (api.current) KEYS[i]?.act(api.current) })
  return (
    <div className="qk" role="toolbar" aria-label={t('Быстрые клавиши')} ref={root}>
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
