import { useState } from 'react'
import { emptyProgress, normalize, type Progress, type Settings as S } from '../game'
import { BackBar, type ScreenProps, LangSwitch } from './common'
import { clearSandbox } from './store'
import { SIZE_PRESETS, presetFor } from './sizes'
import { t } from '../i18n'

function encode(p: Progress): string {
  const json = JSON.stringify(p)
  const bytes = new TextEncoder().encode(json)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return 'CMD1:' + btoa(bin)
}

function decode(code: string): Progress | null {
  try {
    const t = code.trim()
    const json = t.startsWith('{') ? t : new TextDecoder().decode(Uint8Array.from(atob(t.replace(/^CMD1:/, '').replace(/\s+/g, '')), c => c.charCodeAt(0)))
    const p = JSON.parse(json)
    if (typeof p !== 'object' || p === null || typeof p.xp !== 'number') return null
    return normalize(p)
  } catch {
    return null
  }
}

export function Settings({ progress, update }: ScreenProps) {
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const st = progress.settings
  const set = (patch: Partial<S>) => update(p => ({ ...p, settings: { ...p.settings, ...patch } }))

  const exportCode = encode(progress)
  const copy = async () => {
    try { await navigator.clipboard.writeText(exportCode); setMsg(t('Код прогресса скопирован. Вставь его на другом устройстве в поле ниже.')) }
    catch { setMsg(t('Не получилось скопировать автоматически. Выдели код в поле и скопируй вручную.')); setCode(exportCode) }
  }
  const download = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'cmd-progress.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const importCode = (text: string) => {
    const p = decode(text)
    if (!p) { setMsg(t('Код не подошел. Проверь, что он скопирован целиком.')); return }
    update(() => p)
    setCode('')
    setMsg(t('Прогресс загружен: {0} XP.', p.xp))
  }
  const importFile = async (f: File | undefined) => { if (f) importCode(await f.text()) }

  return (
    <div className="page page--settings">
      <BackBar to="#/me" title={t('Настройки')} />

      <section className="setgroup">
        <h2 className="setgroup__title">{t('Язык')}</h2>
        <p className="note">{t('Язык интерфейса и уроков. Команды cmd одинаковые на любом языке.')}</p>
        <LangSwitch wide />
      </section>

      <section className="setgroup">
        <h2 className="setgroup__title">{t('Удобство')}</h2>
        <div className="sizes" role="radiogroup" aria-label={t('Размер интерфейса')}>
          <span className="setrow__label">{t('Размер интерфейса')}</span>
          <span className="setrow__hint">{t('Каждый вариант это готовый выверенный вид: интерфейс и терминал меняются вместе, ничего не съезжает.')}</span>
          <div className="sizes__list">
            {SIZE_PRESETS.map(p => {
              const on = presetFor(st.fontScale).scale === p.scale
              return (
                <button key={p.scale} type="button" role="radio" aria-checked={on} className={on ? 'size size--on' : 'size'} onClick={() => set({ fontScale: p.scale })}>
                  <span className="size__aa" style={{ fontSize: `${p.scale * 1.25}rem` }}>{t('Аа')}</span>
                  <span className="size__label">{p.label}</span>
                  <span className="size__note">{t('{0} символов в строке. {1}', p.cols, p.note)}</span>
                </button>
              )
            })}
          </div>
          <div className="sizes__preview" aria-hidden>
            <span>C:\Users\user&gt;dir /b</span>
            <span>Desktop</span>
            <span>Documents</span>
            <span>{'04.12.2026  17:29    <DIR>          Downloads'}</span>
          </div>
        </div>
        <Toggle label={t('Звуки')} hint={t('Короткие сигналы при успехе и ошибке')} on={st.sound} onChange={v => set({ sound: v })} />
        <Toggle label={t('Объяснять ошибки')} hint={t('Под каждой ошибкой появится пояснение простыми словами')} on={st.explain} onChange={v => set({ explain: v })} />
        <Toggle label={t('Меньше анимации')} hint={t('Без мигания и всплывающих эффектов')} on={st.reducedMotion} onChange={v => set({ reducedMotion: v })} />
      </section>

      <section className="setgroup">
        <h2 className="setgroup__title">{t('Перенос прогресса')}</h2>
        <p className="note">{t('Прогресс хранится в этом браузере. Чтобы продолжить на другом устройстве, скопируй код здесь и вставь его там.')}</p>
        <div className="setbtns">
          <button type="button" className="btn btn--small" onClick={copy}>{t('Скопировать код')}</button>
          <button type="button" className="btn btn--small" onClick={download}>{t('Скачать файл')}</button>
          <label className="btn btn--small">
            {t('Загрузить файл')}
            <input type="file" accept=".json,application/json" hidden onChange={e => importFile(e.target.files?.[0])} />
          </label>
        </div>
        <textarea className="search setcode" rows={3} placeholder={t('Вставь сюда код прогресса с другого устройства')} value={code} onChange={e => setCode(e.target.value)} />
        <button type="button" className="btn btn--small" disabled={!code.trim()} onClick={() => importCode(code)}>{t('Загрузить из кода')}</button>
        {msg && <p className="setmsg" role="status">{msg}</p>}
      </section>

      <p className="note version">{t('Версия приложения от {0}. Обновления приходят сами, приложение перезагрузится при выходе новой версии.', __BUILD__)}</p>

      <section className="setgroup setgroup--danger">
        <h2 className="setgroup__title">{t('Сброс')}</h2>
        {!confirmReset
          ? <button type="button" className="btn btn--small btn--danger" onClick={() => setConfirmReset(true)}>{t('Сбросить весь прогресс')}</button>
          : (
            <div className="confirm">
              <p>{t('Опыт, звезды, достижения и диск песочницы удалятся без возможности вернуть. Если хочешь сохранить копию, сначала скачай файл выше.')}</p>
              <div className="setbtns">
                <button type="button" className="btn btn--small btn--danger" onClick={() => { clearSandbox(); update(() => emptyProgress()); setConfirmReset(false); setMsg(t('Прогресс сброшен.')) }}>{t('Да, сбросить')}</button>
                <button type="button" className="btn btn--small" onClick={() => setConfirmReset(false)}>{t('Отмена')}</button>
              </div>
            </div>
          )}
      </section>
    </div>
  )
}

function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="setrow">
      <span className="setrow__text"><span className="setrow__label">{label}</span><span className="setrow__hint">{hint}</span></span>
      <input type="checkbox" className="switch" checked={on} onChange={e => onChange(e.target.checked)} />
    </label>
  )
}
