// "Задачи мастера": long missions for players who finished the worlds. Several commands, no lessons.
import type { World, Setup } from './types'
import { ADMIN_TITLE, hostsEntries, type Shell } from '../engine'
import { HOME, runScript, isFile } from './checks'

const TEMP = `${HOME}\\AppData\\Local\\Temp`
const RUN_CU = 'hkey_current_user\\software\\microsoft\\windows\\currentversion\\run'
const elevate = (sh: Shell) => { sh.sys.admin = true; sh.title = ADMIN_TITLE }
const asAdmin = (prepare?: (sh: Shell) => void, extra?: Setup): Setup => ({ ...extra, prepare: sh => { elevate(sh); prepare?.(sh) } })

export const pro: World = {
  id: 'pro',
  title: 'Задачи мастера',
  tagline: 'Большие задачи на все миры сразу. Нормы жесткие, подсказки дорогие',
  glyph: 'PRO',
  theme: 'amber',
  lessons: [],
  missions: [
    {
      id: 'pro-temp',
      title: 'Генеральная уборка',
      requires: 'w4',
      story: 'Папка %TEMP% забита мусором: файлы и вложенные папки. Напиши clean.bat, который очищает ее полностью, но саму папку TEMP оставляет. Запусти его.',
      setup: {
        files: {
          'Users\\user\\AppData\\Local\\Temp\\a.tmp': 'x',
          'Users\\user\\AppData\\Local\\Temp\\b.log': 'x',
          'Users\\user\\AppData\\Local\\Temp\\setup_123\\big.cab': 'x'.repeat(500),
          'Users\\user\\AppData\\Local\\Temp\\setup_123\\inner\\x.dat': 'x'
        }
      },
      check: c => {
        if (!c.all.some(x => x.kind === 'batch')) return false
        const r = runScript(c, `${HOME}\\clean.bat`)
        const fs = (r ?? { shell: c.shell }).shell.fs
        return fs.isDir(TEMP) && fs.list(TEMP, true).length === 0 && c.shell.fs.isDir(TEMP) && c.shell.fs.list(TEMP, true).length === 0
      },
      hints: ['Файлы удаляет del /s /q, а папки нужно перебрать циклом.', 'for /d перебирает папки, rd /s /q удаляет каждую. В bat-файле переменная цикла пишется %%d.', 'echo @echo off> clean.bat\necho del /s /q "%TEMP%\\*" ^>nul>> clean.bat\necho for /d %%d in ("%TEMP%\\*") do rd /s /q "%%d">> clean.bat\nclean'],
      par: 4,
      solution: 'echo @echo off> clean.bat\necho del /s /q "%TEMP%\\*" ^>nul>> clean.bat\necho for /d %%d in ("%TEMP%\\*") do rd /s /q "%%d">> clean.bat\nclean'
    },
    {
      id: 'pro-github',
      title: 'Сайт-невидимка',
      requires: 'w5',
      story: 'github.com перестал открываться только на этом компьютере, а у соседей работает. ping показывает странный адрес. Найди причину и убери ее так, чтобы остальные записи в hosts остались. Докажи, что github.com снова отвечает.',
      setup: {
        files: { 'Windows\\System32\\drivers\\etc\\hosts': '# hosts\r\n127.0.0.1       localhost\r\n10.0.0.99 github.com\r\n192.168.178.44 nas\r\n' }
      },
      check: c => {
        const h = hostsEntries(c.shell)
        return !h['github.com'] && h['localhost'] === '127.0.0.1' && h['nas'] === '192.168.178.44' && c.all.some(x => x.name === 'ping' && /github/i.test(x.argsRaw) && x.code === 0)
      },
      hints: ['Сравни адрес из ping с ответом nslookup. Кто-то из них врет, и это не DNS.', 'findstr /v выводит все строки, кроме подходящих. Сохрани их в новый файл и замени им hosts.', 'cd C:\\Windows\\System32\\drivers\\etc\nfindstr /v "github" hosts > hosts.new\ncopy /y hosts.new hosts\nping -n 1 github.com'],
      par: 5,
      solution: 'cd C:\\Windows\\System32\\drivers\\etc\nfindstr /v "github" hosts > hosts.new\ncopy /y hosts.new hosts\nping -n 1 github.com'
    },
    {
      id: 'pro-report',
      title: 'Отчет одной кнопкой',
      requires: 'w6',
      story: 'Напиши report.bat, который создает на рабочем столе отчет.txt: имя компьютера, строку с названием ОС, строку с IPv4-адресом и число запущенных процессов. Запусти его. Отчет должен перезаписываться при каждом запуске, а не расти.',
      check: c => {
        if (!c.all.some(x => x.kind === 'batch')) return false
        const r = runScript(c, `${HOME}\\report.bat`)
        if (!r) return false
        runScript({ ...c, shell: r.shell }, `${HOME}\\report.bat`)
        const twice = runScript({ ...c, shell: r.shell }, `${HOME}\\report.bat`)
        const n = twice?.shell.fs.get(`${HOME}\\Desktop\\отчет.txt`)
        if (n?.type !== 'file') return false
        const t = n.content
        return /DESKTOP-CMD/.test(t) && /Название ОС/.test(t) && /IPv4/.test(t) && /^\s*\d+\s*$/m.test(t) && (t.match(/Название ОС/g) ?? []).length === 1
      },
      hints: ['Первая команда пишет в файл через >, остальные дописывают через >>.', 'hostname, systeminfo | find, ipconfig | find и tasklist | find /c ".exe". При записи скрипта через echo экранируй > и | знаком ^.', 'echo @echo off> report.bat\necho hostname ^> "%USERPROFILE%\\Desktop\\отчет.txt">> report.bat\necho systeminfo ^| find "Название ОС" ^>^> "%USERPROFILE%\\Desktop\\отчет.txt">> report.bat\necho ipconfig ^| find "IPv4" ^>^> "%USERPROFILE%\\Desktop\\отчет.txt">> report.bat\necho tasklist ^| find /c ".exe" ^>^> "%USERPROFILE%\\Desktop\\отчет.txt">> report.bat\nreport'],
      par: 6,
      solution: 'echo @echo off> report.bat\necho hostname ^> "%USERPROFILE%\\Desktop\\отчет.txt">> report.bat\necho systeminfo ^| find "Название ОС" ^>^> "%USERPROFILE%\\Desktop\\отчет.txt">> report.bat\necho ipconfig ^| find "IPv4" ^>^> "%USERPROFILE%\\Desktop\\отчет.txt">> report.bat\necho tasklist ^| find /c ".exe" ^>^> "%USERPROFILE%\\Desktop\\отчет.txt">> report.bat\nreport'
    },
    {
      id: 'pro-friend',
      title: 'Компьютер подруги',
      requires: 'w6',
      story: 'Подруга принесла ноутбук: через 5 минут он сам выключится, плеер завис намертво, Windows ругается на системные файлы, а флешка E: с ошибками. Окно обычное. Почини все четыре проблемы.',
      setup: {
        prepare: sh => {
          sh.sys.shutdown = 'выключение через 300 с'
          sh.processes.push({ pid: 7444, name: 'player.exe', memKb: 120_000, session: 'Console', hung: true })
          sh.sys.corrupt = ['C:\\Windows\\System32\\notepad.exe']
          sh.sys.badSectors = true
        }
      },
      check: c => c.shell.sys.shutdown === null && !c.shell.processes.some(p => p.hung) && !c.shell.sys.corrupt.length && !c.shell.sys.badSectors,
      hints: ['Начни с самого срочного: выключения.', 'Зависший плеер закрывается с /f. Для sfc и chkdsk нужны права администратора.', 'shutdown /a\ntaskkill /f /im player.exe\nrunas /user:Администратор cmd\n1\nsfc /scannow\nchkdsk E: /f'],
      par: 6,
      solution: 'shutdown /a\ntaskkill /f /im player.exe\nrunas /user:Администратор cmd\n1\nsfc /scannow\nchkdsk E: /f'
    },
    {
      id: 'pro-parasite',
      title: 'Паразит с тремя жизнями',
      requires: 'w7',
      story: 'Программа helper.exe ест память. Ее закрывают, а она возвращается: прописана в автозагрузке HKCU и в планировщике заданием Helper. Уничтожь все три следа: процесс, запись Run и задание. OneDrive не трогай.',
      setup: asAdmin(sh => {
        sh.processes.push({ pid: 8088, name: 'helper.exe', memKb: 1_200_000, session: 'Console' })
        sh.sys.reg[RUN_CU].values.Helper = { type: 'REG_SZ', data: 'C:\\Users\\Public\\helper.exe' }
        sh.sys.tasks.push({ name: 'Helper', run: 'C:\\Users\\Public\\helper.exe', schedule: 'при входе в систему', time: '00:00', enabled: true })
      }),
      check: c => !c.shell.processes.some(p => p.name === 'helper.exe') && !c.shell.sys.reg[RUN_CU].values.Helper && !!c.shell.sys.reg[RUN_CU].values.OneDrive && !c.shell.sys.tasks.some(t => t.name === 'Helper'),
      hints: ['Три разные команды: taskkill, reg и schtasks.', 'reg delete ... /v Helper /f и schtasks /delete /tn Helper /f.', 'taskkill /f /im helper.exe\nreg delete HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run /v Helper /f\nschtasks /delete /tn Helper /f'],
      par: 3,
      solution: 'taskkill /f /im helper.exe\nreg delete HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run /v Helper /f\nschtasks /delete /tn Helper /f'
    },
    {
      id: 'pro-intruder',
      title: 'Чужой в системе',
      requires: 'w7',
      story: 'После подозрительной программы в системе появились: пользователь support с правами администратора, служба RemoteHelp, которая запускается сама, и правило брандмауэра Remote, открывающее порт 4444. Убери пользователя, останови и отключи службу и удали правило.',
      setup: asAdmin(sh => {
        sh.sys.accounts.push({ name: 'support', admin: true, active: true })
        sh.sys.services.push({ name: 'RemoteHelp', display: 'Remote Help Service', state: 'RUNNING', start: 'auto', path: 'C:\\ProgramData\\rh\\rh.exe' })
        sh.sys.rules.push({ name: 'Remote', dir: 'in', action: 'allow', protocol: 'TCP', port: '4444' })
      }),
      check: c => {
        const s = c.shell.sys.services.find(x => x.name === 'RemoteHelp')
        return !c.shell.sys.accounts.some(a => a.name === 'support') && s?.state === 'STOPPED' && s.start === 'disabled' && !c.shell.sys.rules.some(r => r.name === 'Remote') && c.shell.sys.accounts.some(a => a.name === 'user')
      },
      hints: ['Пользователи через net user, службы через sc, правила через netsh.', 'net user support /delete, sc stop и sc config ... start= disabled, netsh advfirewall firewall delete rule.', 'net user support /delete\nsc stop RemoteHelp\nsc config RemoteHelp start= disabled\nnetsh advfirewall firewall delete rule name=Remote'],
      par: 4,
      solution: 'net user support /delete\nsc stop RemoteHelp\nsc config RemoteHelp start= disabled\nnetsh advfirewall firewall delete rule name=Remote'
    },
    {
      id: 'pro-night',
      title: 'Ночной архивариус',
      requires: 'w7',
      story: 'Напиши backup.bat в домашней папке: он зеркалит Documents на флешку в E:\\Backup и пишет ГОТОВО, если robocopy отработал без ошибок (код меньше 8), иначе ОШИБКА. Создай задание Архив, которое каждый день в 23:00 запускает этот скрипт по полному пути, и запусти задание один раз.',
      setup: asAdmin(),
      check: c => {
        const t = c.shell.sys.tasks.find(x => x.name.toLowerCase() === 'архив')
        if (!t || !/ежедневно/.test(t.schedule) || t.time !== '23:00' || !/backup\.bat/i.test(t.run)) return false
        if (!isFile('E:\\Backup\\notes.txt')(c)) return false
        const r = runScript(c, `${HOME}\\backup.bat`)
        return !!r && /ГОТОВО/.test(r.out) && !/ОШИБКА/.test(r.out)
      },
      hints: ['В скрипте две строки после @echo off: robocopy и проверка if errorlevel 8.', 'Вывод robocopy спрячь в nul. В задании /tr укажи C:\\Users\\user\\backup.bat.', 'echo @echo off> backup.bat\necho robocopy "%USERPROFILE%\\Documents" E:\\Backup /mir ^>nul>> backup.bat\necho if errorlevel 8 (echo ОШИБКА) else (echo ГОТОВО)>> backup.bat\nschtasks /create /tn Архив /tr C:\\Users\\user\\backup.bat /sc daily /st 23:00\nschtasks /run /tn Архив'],
      par: 5,
      solution: 'echo @echo off> backup.bat\necho robocopy "%USERPROFILE%\\Documents" E:\\Backup /mir ^>nul>> backup.bat\necho if errorlevel 8 (echo ОШИБКА) else (echo ГОТОВО)>> backup.bat\nschtasks /create /tn Архив /tr C:\\Users\\user\\backup.bat /sc daily /st 23:00\nschtasks /run /tn Архив'
    },
    {
      id: 'pro-grandma',
      title: 'Флешка для бабушки',
      requires: 'w7',
      story: 'Бабушка просит фотографии на флешке, но флешка не определяется: в diskpart на ней раздел RAW. Подготовь ее в FAT32 с меткой ФОТО под буквой F и скопируй туда папку Pictures\\Бабушка целиком.',
      setup: asAdmin(sh => {
        delete sh.fs.drives.E
        const v = sh.sys.volumes.find(x => x.disk === 1)!
        v.letter = ''
        v.fs = 'RAW'
        v.label = ''
      }, { files: { 'Users\\user\\Pictures\\Бабушка\\дача.jpg': 'JFIF', 'Users\\user\\Pictures\\Бабушка\\Юбилей\\торт.jpg': 'JFIF' } }),
      check: c => c.shell.sys.volumes.some(v => v.letter === 'F' && v.fs === 'FAT32' && v.label === 'ФОТО') && isFile('F:\\Юбилей\\торт.jpg')(c) && isFile('F:\\дача.jpg')(c),
      hints: ['Сначала diskpart: выбрать диск 1, форматировать, назначить букву, выйти.', 'Потом robocopy с ключом /e из Pictures\\Бабушка в F:\\.', 'diskpart\nselect disk 1\nformat fs=fat32 label=ФОТО quick\nassign letter=F\nexit\nrobocopy Pictures\\Бабушка F:\\ /e'],
      par: 6,
      solution: 'diskpart\nselect disk 1\nformat fs=fat32 label=ФОТО quick\nassign letter=F\nexit\nrobocopy Pictures\\Бабушка F:\\ /e'
    }
  ]
}
