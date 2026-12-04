import { useState } from 'react'
import { emptyProgress, normalize, type Progress, type Settings as S } from '../game'
import { BackBar, type ScreenProps } from './common'
import { clearSandbox } from './store'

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
    try { await navigator.clipboard.writeText(exportCode); setMsg('Код прогресса скопирован. Вставь его на другом устройстве в поле ниже.') }
    catch { setMsg('Не получилось скопировать автоматически. Выдели код в поле и скопируй вручную.'); setCode(exportCode) }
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
    if (!p) { setMsg('Код не подошел. Проверь, что он скопирован целиком.'); return }
    update(() => p)
    setCode('')
    setMsg(`Прогресс загружен: ${p.xp} XP.`)
  }
  const importFile = async (f: File | undefined) => { if (f) importCode(await f.text()) }

  return (
    <div className="page page--settings">
      <BackBar to="#/me" title="Настройки" />

      <section className="setgroup">
        <h2 className="setgroup__title">Удобство</h2>
        <div className="setrow">
          <span className="setrow__label">Размер текста</span>
          <div className="seg" role="radiogroup" aria-label="Размер текста">
            {[[0.9, 'Мельче'], [1, 'Обычный'], [1.15, 'Крупнее'], [1.3, 'Крупный']].map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={st.fontScale === v} className={st.fontScale === v ? 'seg__b seg__b--on' : 'seg__b'} onClick={() => set({ fontScale: v as number })}>{l}</button>
            ))}
          </div>
        </div>
        <Toggle label="Звуки" hint="Короткие сигналы при успехе и ошибке" on={st.sound} onChange={v => set({ sound: v })} />
        <Toggle label="Объяснять ошибки" hint="Под каждой ошибкой появится пояснение простыми словами" on={st.explain} onChange={v => set({ explain: v })} />
        <Toggle label="Меньше анимации" hint="Без мигания и всплывающих эффектов" on={st.reducedMotion} onChange={v => set({ reducedMotion: v })} />
      </section>

      <section className="setgroup">
        <h2 className="setgroup__title">Перенос прогресса</h2>
        <p className="note">Прогресс хранится в этом браузере. Чтобы продолжить на другом устройстве, скопируй код здесь и вставь его там.</p>
        <div className="setbtns">
          <button type="button" className="btn btn--small" onClick={copy}>Скопировать код</button>
          <button type="button" className="btn btn--small" onClick={download}>Скачать файл</button>
          <label className="btn btn--small">
            Загрузить файл
            <input type="file" accept=".json,application/json" hidden onChange={e => importFile(e.target.files?.[0])} />
          </label>
        </div>
        <textarea className="search setcode" rows={3} placeholder="Вставь сюда код прогресса с другого устройства" value={code} onChange={e => setCode(e.target.value)} />
        <button type="button" className="btn btn--small" disabled={!code.trim()} onClick={() => importCode(code)}>Загрузить из кода</button>
        {msg && <p className="setmsg" role="status">{msg}</p>}
      </section>

      <section className="setgroup setgroup--danger">
        <h2 className="setgroup__title">Сброс</h2>
        {!confirmReset
          ? <button type="button" className="btn btn--small btn--danger" onClick={() => setConfirmReset(true)}>Сбросить весь прогресс</button>
          : (
            <div className="confirm">
              <p>Опыт, звезды, достижения и диск песочницы удалятся без возможности вернуть. Если хочешь сохранить копию, сначала скачай файл выше.</p>
              <div className="setbtns">
                <button type="button" className="btn btn--small btn--danger" onClick={() => { clearSandbox(); update(() => emptyProgress()); setConfirmReset(false); setMsg('Прогресс сброшен.') }}>Да, сбросить</button>
                <button type="button" className="btn btn--small" onClick={() => setConfirmReset(false)}>Отмена</button>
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
