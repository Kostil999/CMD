import type { World } from './types'
import { world1 } from './world1'
import { world2 } from './world2'
import { world3 } from './world3'

export * from './types'

const soon = (id: string, title: string, tagline: string, glyph: string, theme: string): World => ({
  id, title, tagline, glyph, theme, lessons: [], missions: [], soon: true
})

export const WORLDS: World[] = [
  world1,
  world2,
  world3,
  soon('w4', 'Переменные и скрипты', 'set, %переменные%, bat-файлы, if, for, goto', '%x%', 'win95'),
  soon('w5', 'Сеть', 'ipconfig, ping, tracert, nslookup, netstat, curl', 'ping', 'neon'),
  soon('w6', 'Система и процессы', 'tasklist, taskkill, systeminfo, sfc, chkdsk, shutdown', 'PID', 'terminal'),
  soon('w7', 'Режим администратора', 'reg, sc, schtasks, netsh, icacls, robocopy, diskpart', '#', 'admin')
]
