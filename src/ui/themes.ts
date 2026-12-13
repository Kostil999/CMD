// Every world is an era of terminals. The CSS for each lives in styles.css under .theme-<id>.
import { t } from '../i18n'
export interface ThemeMeta {
  id: string
  era: string
  /** Window title text for the terminal frame */
  frame: string
}

export const THEMES: Record<string, ThemeMeta> = {
  norton: { id: 'norton', era: t('1990, синие панели DOS'), frame: 'C:\\COMMAND.COM' },
  amber: { id: 'amber', era: t('1983, янтарный монитор'), frame: 'AMBER-80' },
  phosphor: { id: 'phosphor', era: t('1978, зеленый фосфор'), frame: 'P1 PHOSPHOR' },
  win95: { id: 'win95', era: t('1995, серые окна'), frame: t('Сеанс MS-DOS') },
  neon: { id: 'neon', era: t('2000-е, ночная сеть'), frame: 'net://localhost' },
  terminal: { id: 'terminal', era: t('Сегодня, Windows Terminal'), frame: t('Командная строка') },
  blueprint: { id: 'blueprint', era: t('Чертежная доска сценариев'), frame: 'script.cmd' },
  rescue: { id: 'rescue', era: t('Среда восстановления'), frame: 'X:\\Windows\\system32' },
  server: { id: 'server', era: t('Серверная'), frame: 'admin@SRV-01' },
  admin: { id: 'admin', era: t('Режим администратора'), frame: t('Администратор: Командная строка') },
  sandbox: { id: 'sandbox', era: t('Песочница'), frame: t('Командная строка') }
}

export const themeOf = (id: string): ThemeMeta => THEMES[id] ?? THEMES.terminal
