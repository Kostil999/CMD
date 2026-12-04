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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
