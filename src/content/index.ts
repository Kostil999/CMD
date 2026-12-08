import type { World } from './types'
import { world1 } from './world1'
import { world2 } from './world2'
import { world3 } from './world3'
import { world4 } from './world4'
import { world5 } from './world5'
import { world6 } from './world6'
import { world7 } from './world7'

export * from './types'
import { stories } from './stories'
import { pro } from './pro'
export { stories, pro }
export { DRILLS, type Drill } from './drills'
export { CARDS, SYNTAX, type CommandCard } from './commands'
export { WHY, type Why } from './why'

const soon = (id: string, title: string, tagline: string, glyph: string, theme: string): World => ({
  id, title, tagline, glyph, theme, lessons: [], missions: [], soon: true
})

/** Mission sets on the training screen: story tasks and master tasks. */
export const TRAIN_SETS: World[] = [stories, pro]

export const WORLDS: World[] = [
  world1,
  world2,
  world3,
  world4,
  world5,
  world6,
  world7,
  soon('w8', 'Мастер скриптов', 'setlocal, !задержка!, функции через call :метка, подстроки %x:~0,3%, замены, for /f по выводу команд', 'fn()', 'blueprint'),
  soon('w9', 'Спасатель Windows', 'среда восстановления, bcdedit, bootrec, DISM, точки восстановления, вирусы без антивируса', 'SOS', 'rescue'),
  soon('w10', 'Сеть предприятия', 'net use, net share, удаленный рабочий стол, ssh, scp, shutdown /m, общие папки и принтеры', '\\\\', 'server')
]
