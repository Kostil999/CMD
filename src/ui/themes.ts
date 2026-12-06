// Every world is an era of terminals. The CSS for each lives in styles.css under .theme-<id>.
export interface ThemeMeta {
  id: string
  era: string
  /** Window title text for the terminal frame */
  frame: string
}

export const THEMES: Record<string, ThemeMeta> = {
  norton: { id: 'norton', era: '1990, синие панели DOS', frame: 'C:\\COMMAND.COM' },
  amber: { id: 'amber', era: '1983, янтарный монитор', frame: 'AMBER-80' },
  phosphor: { id: 'phosphor', era: '1978, зеленый фосфор', frame: 'P1 PHOSPHOR' },
  win95: { id: 'win95', era: '1995, серые окна', frame: 'Сеанс MS-DOS' },
  neon: { id: 'neon', era: '2000-е, ночная сеть', frame: 'net://localhost' },
  terminal: { id: 'terminal', era: 'Сегодня, Windows Terminal', frame: 'Командная строка' },
  blueprint: { id: 'blueprint', era: 'Чертежная доска сценариев', frame: 'script.cmd' },
  rescue: { id: 'rescue', era: 'Среда восстановления', frame: 'X:\\Windows\\system32' },
  server: { id: 'server', era: 'Серверная', frame: 'admin@SRV-01' },
  admin: { id: 'admin', era: 'Режим администратора', frame: 'Администратор: Командная строка' },
  sandbox: { id: 'sandbox', era: 'Песочница', frame: 'Командная строка' }
}

export const themeOf = (id: string): ThemeMeta => THEMES[id] ?? THEMES.terminal
