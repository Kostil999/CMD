import { useEffect, useRef, useState } from 'react'
import { createShell, type ShellSnapshot, type RunResult, Shell, VirtualFS } from '../engine'
import { Terminal, type TerminalApi } from './Terminal'
import { QuickKeys } from './QuickKeys'
import { BottomNav, type ScreenProps } from './common'
import { loadSandbox, saveSandbox, clearSandbox } from './store'
import { recordRun } from '../game'
import { t } from '../i18n'

function makeShell(): Shell {
  const sh = createShell()
  const saved = loadSandbox<ShellSnapshot>()
  if (saved) {
    try { sh.fs = new VirtualFS(saved.fs); sh.restore(saved) } catch { /* corrupted save: start clean */ }
  }
  sh.title = t('Песочница')
  return sh
}

export function Sandbox({ cmd, update, progress }: ScreenProps & { cmd?: string }) {
  const [shell, setShell] = useState(makeShell)
  const [session, setSession] = useState(0)
  const api = useRef<TerminalApi>(null)

  useEffect(() => { if (cmd) api.current?.type(cmd) }, [cmd, session])

  const onRun = (_: string, r: RunResult, explained: number) => {
    saveSandbox(shell.snapshot())
    update(p => recordRun(p, r, 'sandbox', explained))
  }

  const reset = () => {
    clearSandbox()
    setShell(makeShell())
    setSession(s => s + 1)
  }

  return (
    <div className="page page--sandbox theme-terminal">
      <header className="sbhead">
        <div>
          <h1 className="sbhead__title">{t('Песочница')}</h1>
          <p className="sbhead__sub">{t('Свободная практика без заданий. Диск сохраняется между визитами, ломать можно все.')}</p>
        </div>
        <button type="button" className="ghost" onClick={reset}>{t('Новый диск')}</button>
      </header>
      <div className="sbterm">
        <Terminal shell={shell} onRun={onRun} explain={progress.settings.explain} title={t('Командная строка')} autoFocus apiRef={api} sessionKey={session} />
        <QuickKeys api={api} />
      </div>
      <BottomNav active="sandbox" />
    </div>
  )
}
