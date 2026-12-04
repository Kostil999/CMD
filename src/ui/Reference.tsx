import { useMemo, useState } from 'react'
import { ALL_COMMANDS } from '../engine'
import { BottomNav, type ScreenProps } from './common'

export function Reference({ progress }: ScreenProps) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return ALL_COMMANDS.filter(c => !c.hidden)
      .filter(c => !s || c.names.some(n => n.includes(s)) || c.summary.toLowerCase().includes(s))
      .sort((a, b) => a.names[0].localeCompare(b.names[0]))
  }, [q])
  const known = new Set(progress.deck)
  const learned = ALL_COMMANDS.filter(c => c.names.some(n => known.has(n))).length

  return (
    <div className="page page--ref">
      <header className="refhead">
        <h1 className="refhead__title">Справочник</h1>
        <p className="refhead__sub">Освоено команд: <b>{learned}</b> из {ALL_COMMANDS.length}. Команда считается освоенной, когда ты хоть раз выполнил ее без ошибки.</p>
        <input className="search" type="search" placeholder="Найти команду или действие: копировать, удалить..." value={q} onChange={e => setQ(e.target.value)} aria-label="Поиск по командам" />
      </header>
      <ul className="refs">
        {list.map(c => {
          const id = c.names[0]
          const has = c.names.some(n => known.has(n))
          return (
            <li key={id} className={has ? 'ref ref--known' : 'ref'}>
              <button type="button" className="ref__head" onClick={() => setOpen(open === id ? null : id)} aria-expanded={open === id}>
                <code className="ref__name">{c.names.join(' / ')}</code>
                <span className="ref__sum">{c.summary}</span>
              </button>
              {open === id && (
                <div className="ref__body">
                  <pre>{c.usage}</pre>
                  <a className="btn btn--small" href={`#/sandbox/${encodeURIComponent(id + ' ')}`}>Попробовать в песочнице</a>
                </div>
              )}
            </li>
          )
        })}
        {!list.length && <li className="empty">Ничего не нашлось. Попробуй другое слово или открой help в песочнице.</li>}
      </ul>
      <BottomNav active="ref" />
    </div>
  )
}
