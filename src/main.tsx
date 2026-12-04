import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/cascadia-code'
import '@fontsource-variable/golos-text'
import './styles.css'
import { App } from './ui/App'
import { registerSW } from 'virtual:pwa-register'

// Updates: check on start, every 30 minutes and whenever the app comes back to the screen,
// and reload by itself as soon as a new version is installed.
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() { updateSW(true) },
  onRegisteredSW(_url, reg) {
    if (!reg) return
    const check = () => { if (navigator.onLine) reg.update().catch(() => {}) }
    setInterval(check, 30 * 60 * 1000)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
  }
})

// Keep the layout above the on-screen keyboard on phones
// iOS shifts the page up when the keyboard opens: track the visible area (height and top offset)
// so screens pinned with position: fixed stay exactly where the user sees them.
const vv = window.visualViewport
const setVh = () => {
  const root = document.documentElement.style
  root.setProperty('--vh', `${(vv?.height ?? innerHeight)}px`)
  root.setProperty('--vv-top', `${Math.max(0, vv?.offsetTop ?? 0)}px`)
}
setVh()
vv?.addEventListener('resize', setVh)
vv?.addEventListener('scroll', setVh)
addEventListener('resize', setVh)

// Fixed-size app on phones: no pinch zoom, no double-tap zoom, no sideways drift.
// iOS Safari ignores user-scalable=no, so gestures are blocked here as well.
const block = (e: Event) => e.preventDefault()
document.addEventListener('gesturestart', block, { passive: false })
document.addEventListener('gesturechange', block, { passive: false })
document.addEventListener('gestureend', block, { passive: false })
document.addEventListener('touchstart', e => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
document.addEventListener('touchmove', e => { if (e.touches.length > 1 || ('scale' in e && (e as TouchEvent & { scale: number }).scale !== 1)) e.preventDefault() }, { passive: false })
let lastTouchEnd = 0
document.addEventListener('touchend', e => {
  const now = Date.now()
  // a second tap within 300 ms would zoom on older iOS; inputs keep their normal behaviour
  if (now - lastTouchEnd < 300 && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) e.preventDefault()
  lastTouchEnd = now
}, { passive: false })
// if the page ever got scrolled sideways (e.g. by the keyboard), snap it back
addEventListener('scroll', () => { if (scrollX !== 0) scrollTo(0, scrollY) }, { passive: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
