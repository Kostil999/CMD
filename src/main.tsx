import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/cascadia-code'
import '@fontsource-variable/golos-text'
import './styles.css'
import { App } from './ui/App'

// Keep the layout above the on-screen keyboard on phones
const vv = window.visualViewport
const setVh = () => document.documentElement.style.setProperty('--vh', `${(vv?.height ?? innerHeight)}px`)
setVh()
vv?.addEventListener('resize', setVh)
addEventListener('resize', setVh)

// Fixed-size app on phones: no pinch zoom, no double-tap zoom, no sideways drift.
// iOS Safari ignores user-scalable=no, so gestures are blocked here as well.
const block = (e: Event) => e.preventDefault()
document.addEventListener('gesturestart', block, { passive: false })
document.addEventListener('gesturechange', block, { passive: false })
document.addEventListener('gestureend', block, { passive: false })
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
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
