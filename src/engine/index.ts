// Public API of the simulator engine. Pure TypeScript: no DOM, no React.
// To move to React Native, reuse src/engine and src/content as they are.

import { Shell, type ShellOptions } from './shell'
import { fileCommands } from './commands/files'
import { systemCommands } from './commands/system'
import { textCommands } from './commands/text'
import { netCommands } from './commands/net'
import { flowCommands } from './commands/flow'
import { adminCommands } from './commands/admin'
import { buildFs, mkDir, type VirtualFS } from './vfs'

export * from './shell'
export * from './vfs'
export * from './sysstate'
export { complete } from './complete'
export { explainError, suggestCommand } from './explain'
export { hostsEntries, HOSTS_FILE } from './commands/net'

export const ALL_COMMANDS = [...systemCommands, ...fileCommands, ...textCommands, ...netCommands, ...flowCommands, ...adminCommands]

/** A typical Windows disk for free practice. */
export function defaultFs(user = 'user'): VirtualFS {
  const h = `Users\\${user}`
  const fs = buildFs({
    'Windows\\System32\\notepad.exe': 'MZ',
    'Windows\\System32\\calc.exe': 'MZ',
    'Windows\\System32\\cmd.exe': 'MZ',
    'Windows\\System32\\ping.exe': 'MZ',
    'Windows\\System32\\drivers\\etc\\hosts': '# Copyright (c) 1993-2009 Microsoft Corp.\r\n#\r\n# This is a sample HOSTS file used by Microsoft TCP/IP for Windows.\r\n127.0.0.1       localhost\r\n',
    'Windows\\Temp\\': null,
    'Program Files\\Common Files\\': null,
    'Program Files\\Mozilla Firefox\\firefox.exe': 'MZ',
    'Program Files (x86)\\': null,
    [`${h}\\Desktop\\Список дел.txt`]: 'Купить молоко\r\nПозвонить маме\r\nДоделать курсовую\r\n',
    [`${h}\\Documents\\notes.txt`]: 'Командная строка это просто.\r\nГлавное практика.\r\n',
    [`${h}\\Documents\\report.docx`]: 'PK....',
    [`${h}\\Documents\\Работа\\`]: null,
    [`${h}\\Downloads\\photo_01.jpg`]: 'JFIF'.repeat(400),
    [`${h}\\Downloads\\photo_02.jpg`]: 'JFIF'.repeat(380),
    [`${h}\\Downloads\\setup.exe`]: 'MZ'.repeat(2000),
    [`${h}\\Downloads\\readme.txt`]: 'Спасибо за загрузку!\r\n',
    [`${h}\\Music\\`]: null,
    [`${h}\\Pictures\\`]: null,
    [`${h}\\AppData\\Local\\Temp\\`]: null,
    [`${h}\\AppData\\Roaming\\`]: null
  })
  // USB flash drive E: (diskpart, chkdsk)
  fs.drives.E = mkDir('E:')
  fs.mkdir('E:\\Фото')
  fs.writeFile('E:\\Фото\\лето.jpg', 'JFIF'.repeat(300))
  fs.writeFile('E:\\Курсовая.docx', 'PK....')
  return fs
}

export function createShell(opts: ShellOptions = {}): Shell {
  const user = opts.user ?? 'user'
  const fs = opts.fs ?? defaultFs(user)
  const appData = fs.get(`C:\\Users\\${user}\\AppData`)
  if (appData) appData.attrs = { hidden: true }
  return new Shell(ALL_COMMANDS, { cwd: `C:\\Users\\${user}`, ...opts, fs })
}
