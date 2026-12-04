// "Почини систему": story missions that mix everything learned.
import type { World } from './types'
import { HOME, ranBatch, runScript, isFile } from './checks'

const DOCS = `${HOME}\\Documents`
const TEMP = `${HOME}\\AppData\\Local\\Temp`

export const stories: World = {
  id: 'fix',
  title: 'Почини систему',
  tagline: 'Сюжетные задачи: компьютер сломался, и починить его можно только из командной строки',
  glyph: 'SOS',
  theme: 'admin',
  lessons: [],
  missions: [
    {
      id: 'fix-virus',
      title: 'Вирус-прятун',
      requires: 'w2',
      story: 'Соседка Галина в панике: после флешки из Documents исчезли все ее файлы. На самом деле вирус сделал их скрытыми и оставил себя: вирус.exe и autorun.inf. Верни видимость всем файлам в Documents и удали оба файла вируса. Подсказка: скрытые файлы видно через dir /a, а атрибут скрытый снимает attrib -h.',
      setup: {
        cwd: DOCS,
        files: {
          'Users\\user\\Documents\\вирус.exe': 'MZ',
          'Users\\user\\Documents\\autorun.inf': '[autorun]\r\nopen=вирус.exe\r\n',
          'Users\\user\\Documents\\рецепты.txt': 'Борщ\r\n'
        },
        prepare: sh => {
          for (const n of sh.fs.list(DOCS, true)) if (n.type === 'file') n.attrs = { hidden: true }
        }
      },
      check: c => {
        const fs = c.shell.fs
        if (fs.get(`${DOCS}\\вирус.exe`) || fs.get(`${DOCS}\\autorun.inf`)) return false
        return ['notes.txt', 'report.docx', 'рецепты.txt'].every(f => { const n = fs.get(`${DOCS}\\${f}`); return !!n && !n.attrs?.hidden })
      },
      hints: ['Сначала посмотри, что на самом деле лежит в папке: dir /a.', 'attrib -h *.* снимет скрытность со всех файлов, после этого их можно удалить через del.', 'attrib -h *.*\ndel вирус.exe autorun.inf'],
      par: 3,
      solution: 'attrib -h *.*\ndel вирус.exe autorun.inf'
    },
    {
      id: 'fix-net',
      title: 'Нет интернета',
      requires: 'w3',
      story: 'Брат пишет: интернет пропал, браузер ничего не открывает. Проверь сетевые настройки, оживи сетевой адаптер и докажи, что связь есть: ping до google.com должен пройти. Подсказка: ipconfig показывает состояние сети, а ключи /release и /renew заново получают адрес.',
      setup: { prepare: sh => { sh.netUp = false } },
      check: c => c.shell.netUp && c.last.some(x => x.name === 'ping' && x.code === 0 && /google\.com/i.test(x.argsRaw)),
      hints: ['Посмотри, что пишет ipconfig.', 'Адрес можно получить заново: ipconfig /renew.', 'ipconfig /renew\nping google.com'],
      par: 3,
      solution: 'ipconfig /renew\nping google.com'
    },
    {
      id: 'fix-proc',
      title: 'Тормозящий ноутбук',
      requires: 'w3',
      story: 'Ноутбук еле шевелится. В фоне висят три копии updater.exe и зависшая game.exe, которая съела всю память. Заверши все эти процессы, но не трогай explorer.exe и chrome.exe. Подсказка: список процессов дает tasklist, а taskkill /im имя завершает процессы по имени.',
      setup: {
        prepare: sh => {
          sh.processes.push(
            { pid: 7001, name: 'updater.exe', memKb: 54_000, session: 'Console' },
            { pid: 7002, name: 'updater.exe', memKb: 51_200, session: 'Console' },
            { pid: 7010, name: 'updater.exe', memKb: 49_900, session: 'Console' },
            { pid: 7444, name: 'game.exe', memKb: 3_812_000, session: 'Console' }
          )
        }
      },
      check: c => {
        const names = c.shell.processes.map(p => p.name.toLowerCase())
        return !names.includes('updater.exe') && !names.includes('game.exe') && names.includes('explorer.exe') && names.includes('chrome.exe')
      },
      hints: ['Найди их: tasklist | find "updater"', 'taskkill /im updater.exe завершит все копии сразу.', 'taskkill /f /im updater.exe\ntaskkill /f /im game.exe'],
      par: 3,
      solution: 'taskkill /f /im updater.exe\ntaskkill /f /im game.exe'
    },
    {
      id: 'fix-disk',
      title: 'Диск забит',
      requires: 'w2',
      story: 'Windows ругается, что на диске нет места. Виновник: временные файлы .tmp в папке TEMP (C:\\Users\\user\\AppData\\Local\\Temp), включая вложенные папки. Удали все .tmp оттуда, но больше ничего не трогай. Подсказка: путь к этой папке лежит в переменной %TEMP%.',
      setup: {
        files: {
          'Users\\user\\AppData\\Local\\Temp\\a1.tmp': 'x'.repeat(5000),
          'Users\\user\\AppData\\Local\\Temp\\a2.tmp': 'x'.repeat(5000),
          'Users\\user\\AppData\\Local\\Temp\\chrome\\cache1.tmp': 'x'.repeat(9000),
          'Users\\user\\AppData\\Local\\Temp\\chrome\\cache2.tmp': 'x'.repeat(9000),
          'Users\\user\\AppData\\Local\\Temp\\setup\\old\\x.tmp': 'x'.repeat(20000),
          'Users\\user\\AppData\\Local\\Temp\\важно.txt': 'не удалять'
        }
      },
      check: c => {
        const fs = c.shell.fs
        let tmp = 0
        const walk = (d: string) => { for (const n of fs.list(d, true)) { if (n.type === 'dir') walk(`${d}\\${n.name}`); else if (/\.tmp$/i.test(n.name)) tmp++ } }
        if (!fs.isDir(TEMP)) return false
        walk(TEMP)
        return tmp === 0 && isFile(`${TEMP}\\важно.txt`)(c)
      },
      hints: ['Перейди туда: cd %TEMP%', 'del умеет удалять во всех подпапках с ключом /s.', 'cd %TEMP%\ndel /s *.tmp'],
      par: 2,
      solution: 'cd %TEMP%\ndel /s *.tmp'
    },
    {
      id: 'fix-auto',
      title: 'Ночная уборка',
      requires: 'w4',
      story: 'Чтобы диск больше не забивался, напиши на рабочем столе cleanup.bat: он удаляет все .tmp в %TEMP% и его подпапках без вопросов и дописывает в log.txt на рабочем столе строку со словом Очистка и датой. Запусти его.',
      setup: {
        cwd: `${HOME}\\Desktop`,
        files: { 'Users\\user\\AppData\\Local\\Temp\\z.tmp': 'x', 'Users\\user\\AppData\\Local\\Temp\\sub\\y.tmp': 'x' }
      },
      check: c => {
        if (!ranBatch(c) && !c.all.some(x => x.kind === 'batch')) return false
        const fs = c.shell.fs
        const log = fs.get(`${HOME}\\Desktop\\log.txt`)
        if (log?.type !== 'file' || !/очистка/i.test(log.content) || !/\d\d\.\d\d\.\d{4}/.test(log.content)) return false
        if (fs.get(`${TEMP}\\z.tmp`) || fs.get(`${TEMP}\\sub\\y.tmp`)) return false
        // must work again on a fresh mess
        const sh = c.shell.clone()
        sh.fs.writeFile(`${TEMP}\\new.tmp`, 'x')
        const r = runScript({ ...c, shell: sh }, 'cleanup')
        return !!r && !r.shell.fs.get(`${TEMP}\\new.tmp`)
      },
      hints: ['Внутри скрипта: del с ключами /s /q и путем %TEMP%\\*.tmp.', 'Строку в лог можно дописать через echo ... >> log.txt, а дату взять из %DATE%. В echo для записи в файл символ > нужно экранировать как ^>.', 'echo @echo off> cleanup.bat\necho del /s /q %TEMP%\\*.tmp ^> nul>> cleanup.bat\necho echo Очистка %DATE% ^>^> log.txt>> cleanup.bat\ncleanup'],
      par: 4,
      solution: 'echo @echo off> cleanup.bat\necho del /s /q %TEMP%\\*.tmp ^> nul>> cleanup.bat\necho echo Очистка %DATE% ^>^> log.txt>> cleanup.bat\ncleanup'
    }
  ]
}
