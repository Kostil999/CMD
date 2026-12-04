import { useCallback, useEffect, useState } from 'react'
import { emptyProgress, dayKey, type Progress, type Storage } from '../game'

const KEY = 'cmd-trainer.progress.v1'

export const browserStorage: Storage = {
  load() {
    try {
      const raw = localStorage.getItem(KEY)
      if (!raw) return null
      const p = JSON.parse(raw) as Progress
      return { ...emptyProgress(), ...p, settings: { ...emptyProgress().settings, ...p.settings } }
    } catch {
      return null
    }
  },
  save(p) {
    try { localStorage.setItem(KEY, JSON.stringify(p)) } catch { /* private mode: progress lives in memory */ }
  }
}

export function useProgress() {
  const [progress, setProgress] = useState<Progress>(() => browserStorage.load() ?? emptyProgress())
  useEffect(() => { browserStorage.save(progress) }, [progress])
  const update = useCallback((f: (p: Progress) => Progress) => setProgress(p => f(p)), [])
  return [progress, update] as const
}

export function touchDay(p: Progress): Progress {
  const k = dayKey(new Date())
  return p.days.includes(k) ? p : { ...p, days: [...p.days.slice(-120), k] }
}

export function addDeck(p: Progress, names: string[]): Progress {
  const fresh = names.map(n => n.toLowerCase()).filter(n => n && !n.startsWith('<') && !p.deck.includes(n))
  return fresh.length ? { ...p, deck: [...p.deck, ...fresh] } : p
}

/** Free sandbox disk is saved separately from progress. */
const SANDBOX = 'cmd-trainer.sandbox.v1'
export function loadSandbox<T>(): T | null {
  try { const r = localStorage.getItem(SANDBOX); return r ? (JSON.parse(r) as T) : null } catch { return null }
}
export function saveSandbox(v: unknown) {
  try { localStorage.setItem(SANDBOX, JSON.stringify(v)) } catch { /* ignore */ }
}
export function clearSandbox() {
  try { localStorage.removeItem(SANDBOX) } catch { /* ignore */ }
}
