// Web side of the interface language: the saved choice and loading dictionaries.
// Dictionaries are separate chunks, so a player downloads only the language they use
// (the service worker still caches all of them for offline use).
import { setLang, isLang, type Lang, type Dict } from '../i18n'

const KEY = 'cmd-trainer.lang'
const PROGRESS = 'cmd-trainer.progress.v1'

const FILES = import.meta.glob<{ default: Dict }>('../i18n/*/*.json')

/** Language from the link, then the saved choice; a new player gets the browser language, an existing one keeps Russian. */
export function savedLang(): Lang {
  // a link may carry the language: ...?lang=de
  const fromUrl = new URLSearchParams(location.search).get('lang')
  if (isLang(fromUrl)) {
    try { localStorage.setItem(KEY, fromUrl) } catch { /* ignore */ }
    return fromUrl
  }
  try {
    const v = localStorage.getItem(KEY)
    if (isLang(v)) return v
    if (localStorage.getItem(PROGRESS)) return 'ru'
  } catch { /* private mode */ }
  for (const l of navigator.languages ?? [navigator.language]) {
    const code = l.slice(0, 2).toLowerCase()
    if (code === 'ru' || code === 'uk' || code === 'be' || code === 'kk') return 'ru'
    if (code === 'de') return 'de'
    if (code === 'en') return 'en'
  }
  return 'en'
}

export async function loadLang(l: Lang) {
  const dict: Dict = {}
  if (l !== 'ru') {
    const parts = Object.entries(FILES).filter(([p]) => p.startsWith(`../i18n/${l}/`))
    for (const [, load] of parts) Object.assign(dict, (await load()).default)
  }
  setLang(l, dict)
  document.documentElement.lang = l
}

/** Save the choice and restart the app in the new language. Progress is not touched. */
export function switchLang(l: Lang) {
  try { localStorage.setItem(KEY, l) } catch { /* ignore */ }
  location.reload()
}
