import { useMemo, useState } from 'react'
import { ALL_COMMANDS } from '../engine'
import { BottomNav, type ScreenProps } from './common'
import { Collection } from './Cards'
import { t } from '../i18n'

export function Reference({ progress, tab }: ScreenProps & { tab?: string }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return ALL_COMMANDS.filter(c => !c.hidden)
      .filter(c => !s || c.names.some(n => n.includes(s)) || t(c.summary).toLowerCase().includes(s))
      .sort((a, b) => a.names[0].localeCompare(b.names[0]))
  }, [q])
  const known = new Set(progress.deck)
  const learned = ALL_COMMANDS.filter(c => c.names.some(n => known.has(n))).length

  return (
    <div className="page page--ref">
      <header className="refhead">
        <div className="tabs" role="tablist">
          <a role="tab" href="#/ref" aria-selected={tab !== 'cards'} className={tab !== 'cards' ? 'tabs__t tabs__t--on' : 'tabs__t'}>{t('Справочник')}</a>
          <a role="tab" href="#/ref/cards" aria-selected={tab === 'cards'} className={tab === 'cards' ? 'tabs__t tabs__t--on' : 'tabs__t'}>{t('Коллекция')}</a>
        </div>
      </header>
      {tab === 'cards' ? <Collection progress={progress} /> : <>
      <header className="refhead">
        <p className="refhead__sub">{t('Освоено команд:')} <b>{learned}</b> {t('из {0}. Команда считается освоенной, когда ты хоть раз выполнил ее без ошибки.', ALL_COMMANDS.length)}</p>
        <input className="search" type="search" placeholder={t('Найти команду или действие: копировать, удалить...')} value={q} onChange={e => setQ(e.target.value)} aria-label={t('Поиск по командам')} />
      </header>
      <ul className="refs">
        {list.map(c => {
          const id = c.names[0]
          const has = c.names.some(n => known.has(n))
          return (
            <li key={id} className={has ? 'ref ref--known' : 'ref'}>
              <button type="button" className="ref__head" onClick={() => setOpen(open === id ? null : id)} aria-expanded={open === id}>
                <code className="ref__name">{c.names.join(' / ')}</code>
                <span className="ref__sum">{t(c.summary)}</span>
              </button>
              {open === id && (
                <div className="ref__body">
                  <pre>{c.usage}</pre>
                  <a className="btn btn--small" href={`#/sandbox/${encodeURIComponent(id + ' ')}`}>{t('Попробовать в песочнице')}</a>
                </div>
              )}
            </li>
          )
        })}
        {!list.length && <li className="empty">{t('Ничего не нашлось. Попробуй другое слово или открой help в песочнице.')}</li>}
      </ul>
      </>}
      <BottomNav active="ref" />
    </div>
  )
}
