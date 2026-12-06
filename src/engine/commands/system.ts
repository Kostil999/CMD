import type { CommandDef, Process } from '../shell'
import { ShellSignal, formatDate, formatTime, parseSwitches } from '../shell'
import { msg } from '../messages'
import { unescapeCaret } from '../parser'
import { evaluate, ArithError } from './arith'
import { groupDigits, SERIAL, unquote } from './util'
import { join } from '../vfs'

const help: CommandDef = {
  names: ['help'],
  summary: 'Справка по командам Windows.',
  usage: 'Вывод справки по командам Windows.\n\nHELP [команда]\n\n  команда   Вывод справки по этой команде. То же самое, что "команда /?".',
  run(ctx) {
    const name = ctx.args[0]
    if (name) {
      const def = ctx.shell.findCommand(name)
      if (!def) { ctx.out('Эта команда не поддерживается служебной программой справки.  Попробуйте "x /?".'.replace('x', name)); return 1 }
      ctx.out(def.usage)
      return 0
    }
    ctx.out('Для получения сведений об определенной команде наберите HELP <имя команды>')
    const rows = ctx.shell.commands().filter(c => !c.hidden).map(c => [c.names[0].toUpperCase(), c.summary] as const)
    rows.sort((a, b) => a[0].localeCompare(b[0]))
    for (const [n, s] of rows) ctx.out(n.padEnd(15) + s)
    ctx.out('')
    ctx.out('Подробнее о каждой команде: имя_команды /?')
    return 0
  }
}

const cls: CommandDef = {
  names: ['cls'],
  summary: 'Очистка экрана.',
  usage: 'Очистка экрана.\n\nCLS',
  run() { throw new ShellSignal('cls') }
}

const echo: CommandDef = {
  names: ['echo'],
  summary: 'Вывод сообщений и переключение режима отображения команд.',
  usage: [
    'Вывод сообщений и переключение режима отображения команд на экране.',
    '',
    '  ECHO [ON | OFF]',
    '  ECHO [сообщение]',
    '  ECHO.            пустая строка',
    '',
    'ECHO без параметров показывает текущий режим.',
    'Спецсимволы > < | & ^ экранируются знаком ^, например: echo 5 ^> 3'
  ].join('\n'),
  run(ctx) {
    // "echo." and "echo:text" are glued forms; "echo text" has one space that is not printed
    if (/^[.:;/\\(+[\]]/.test(ctx.argsRaw)) { ctx.out(unescapeCaret(ctx.argsRaw.slice(1))); return 0 }
    const raw = ctx.argsRaw.replace(/^\s/, '')
    const t = raw.trim()
    if (!t) { ctx.out(ctx.shell.echoOn ? msg.echoOn : msg.echoOff); return 0 }
    if (/^on$/i.test(t)) { ctx.shell.echoOn = true; return 0 }
    if (/^off$/i.test(t)) { ctx.shell.echoOn = false; return 0 }
    ctx.out(unescapeCaret(raw))
    return 0
  }
}

const ver: CommandDef = {
  names: ['ver'],
  summary: 'Вывод версии Windows.',
  usage: 'Вывод версии Windows.\n\nVER',
  run(ctx) {
    ctx.out('')
    ctx.out('Microsoft Windows [Version 10.0.22631.4602]')
    return 0
  }
}

const date: CommandDef = {
  names: ['date'],
  summary: 'Вывод или установка даты.',
  usage: 'Вывод или установка текущей даты.\n\nDATE [/T | дата]\n\n  /T   Только вывести дату, не предлагая ввести новую.',
  run(ctx) {
    const today = formatDate(new Date())
    if (ctx.args[0]?.toLowerCase() === '/t') { ctx.out(today); return 0 }
    if (ctx.args.length) { ctx.err('Клиент не обладает требуемыми правами.'); return 1 }
    ctx.out(`Текущая дата: ${today}`)
    ctx.ask('Введите новую дату (дд-мм-гг): ', (ans, io) => {
      if (!ans) return 0
      io.err('Клиент не обладает требуемыми правами.')
      return 1
    })
    return 0
  }
}

const time: CommandDef = {
  names: ['time'],
  summary: 'Вывод или установка времени.',
  usage: 'Вывод или установка системного времени.\n\nTIME [/T | время]\n\n  /T   Только вывести время, не предлагая ввести новое.',
  run(ctx) {
    const now = new Date()
    if (ctx.args[0]?.toLowerCase() === '/t') { ctx.out(formatTime(now)); return 0 }
    if (ctx.args.length) { ctx.err('Клиент не обладает требуемыми правами.'); return 1 }
    ctx.out(`Текущее время: ${formatTime(now, true)}`)
    ctx.ask('Введите новое время: ', (ans, io) => {
      if (!ans) return 0
      io.err('Клиент не обладает требуемыми правами.')
      return 1
    })
    return 0
  }
}

const set: CommandDef = {
  names: ['set'],
  summary: 'Вывод, установка и удаление переменных среды.',
  usage: [
    'Вывод, установка и удаление переменных среды.',
    '',
    'SET [переменная=[строка]]',
    'SET /A выражение',
    'SET /P переменная=[подсказка]',
    '',
    '  SET              список всех переменных.',
    '  SET P            все переменные, имена которых начинаются на P.',
    '  SET name=Вася    задать переменную, пробелы вокруг = входят в имя и значение.',
    '  SET name=        удалить переменную.',
    '  SET /A x=2+3*4   вычислить выражение: + - * / % ( ) << >> & | ^ и += -= и т.д.',
    '  SET /P x=Имя?    спросить значение у пользователя.',
    '',
    'Значение подставляется так: %name%'
  ].join('\n'),
  run(ctx) {
    const sh = ctx.shell
    const raw = ctx.argsRaw.trim()
    const setVar = (n: string, v: string) => {
      const key = n.toUpperCase()
      if (v === '') delete sh.env[key]
      else sh.env[key] = v
    }
    if (/^\/a(\s|$)/i.test(raw)) {
      const expr = raw.slice(2).trim()
      if (!expr) { ctx.err('Синтаксическая ошибка в команде.'); return 1 }
      try {
        const v = evaluate(unquote(expr), n => sh.getVar(n), (n, val) => setVar(n, val))
        ctx.out(String(v))
        return 0
      } catch (e) {
        if (e instanceof ArithError) { ctx.err(e.message); return 1073750992 }
        throw e
      }
    }
    if (/^\/p(\s|$)/i.test(raw)) {
      // keep the trailing space of the question: "set /p a=Имя? " shows "Имя? "
      const rest = ctx.argsRaw.replace(/^\s+/, '').slice(2).replace(/^\s+/, '')
      const body = /^".*"$/.test(rest.trim()) ? unquote(rest) : rest
      const eq = body.indexOf('=')
      if (eq <= 0) { ctx.err('Синтаксическая ошибка в команде.'); return 1 }
      const name = body.slice(0, eq)
      ctx.ask(body.slice(eq + 1), ans => {
        if (ans !== '') setVar(name, ans)
        return 0
      })
      return 0
    }
    const body = unquote(raw)
    const eq = body.indexOf('=')
    if (!body || eq < 0) {
      const prefix = body.toUpperCase()
      const keys = Object.keys(sh.env).filter(k => k.startsWith(prefix)).sort()
      if (!keys.length) { ctx.err(msg.envNotDefined(body)); return 1 }
      for (const k of keys) ctx.out(`${displayName(k)}=${sh.env[k]}`)
      return 0
    }
    if (eq === 0) { ctx.err('Синтаксическая ошибка в команде.'); return 1 }
    setVar(body.slice(0, eq), body.slice(eq + 1))
    return 0
  }
}

/** Common Windows variables keep their usual case in SET output. */
function displayName(k: string): string {
  const known: Record<string, string> = {
    APPDATA: 'APPDATA', COMPUTERNAME: 'COMPUTERNAME', COMSPEC: 'ComSpec', HOMEDRIVE: 'HOMEDRIVE', HOMEPATH: 'HOMEPATH',
    LOCALAPPDATA: 'LOCALAPPDATA', NUMBER_OF_PROCESSORS: 'NUMBER_OF_PROCESSORS', OS: 'OS', PATH: 'Path', PATHEXT: 'PATHEXT',
    PROCESSOR_ARCHITECTURE: 'PROCESSOR_ARCHITECTURE', PROGRAMFILES: 'ProgramFiles', PROMPT: 'PROMPT', SYSTEMDRIVE: 'SystemDrive',
    SYSTEMROOT: 'SystemRoot', TEMP: 'TEMP', TMP: 'TMP', USERNAME: 'USERNAME', USERPROFILE: 'USERPROFILE', WINDIR: 'windir'
  }
  return known[k] ?? k.toLowerCase()
}

const title: CommandDef = {
  names: ['title'],
  summary: 'Заголовок окна командной строки.',
  usage: 'Изменение заголовка окна командной строки.\n\nTITLE [строка]',
  run(ctx) { ctx.shell.title = ctx.argsRaw.trim() || ctx.shell.title; return 0 }
}

const color: CommandDef = {
  names: ['color'],
  summary: 'Цвета текста и фона в окне.',
  usage: [
    'Установка цветов текста и фона в окне командной строки.',
    '',
    'COLOR [атрибут]',
    '',
    '  атрибут   Две шестнадцатеричные цифры: первая фон, вторая текст.',
    '',
    '    0 = Черный      8 = Серый',
    '    1 = Синий       9 = Светло-синий',
    '    2 = Зеленый     A = Светло-зеленый',
    '    3 = Голубой     B = Светло-голубой',
    '    4 = Красный     C = Светло-красный',
    '    5 = Лиловый     D = Светло-лиловый',
    '    6 = Желтый      E = Светло-желтый',
    '    7 = Белый       F = Ярко-белый',
    '',
    'Пример: COLOR 1E  желтый текст на синем фоне. COLOR без параметров возвращает исходные цвета.'
  ].join('\n'),
  run(ctx) {
    const a = (ctx.args[0] ?? '07').toUpperCase()
    if (!/^[0-9A-F]{1,2}$/.test(a)) { ctx.out(color.usage); return 1 }
    const v = a.length === 1 ? '0' + a : a
    if (v[0] === v[1]) return 1
    ctx.shell.color = v
    return 0
  }
}

const pushd: CommandDef = {
  names: ['pushd'],
  summary: 'Запомнить текущую папку и перейти в другую.',
  usage: 'Сохранение текущей папки в стеке и переход в указанную.\n\nPUSHD [путь]\n\nВернуться обратно: POPD',
  run(ctx) {
    const sh = ctx.shell
    if (!ctx.args.length) { for (const d of [...sh.dirStack].reverse()) ctx.out(d); return 0 }
    const abs = sh.resolve(unquote(ctx.argsRaw))
    if (!sh.fs.isDir(abs)) { ctx.err(msg.pathNotFound); return 1 }
    sh.dirStack.push(sh.cwd)
    sh.cwd = abs
    return 0
  }
}

const popd: CommandDef = {
  names: ['popd'],
  summary: 'Вернуться в папку, сохраненную командой PUSHD.',
  usage: 'Переход в папку, сохраненную командой PUSHD.\n\nPOPD',
  run(ctx) {
    const d = ctx.shell.dirStack.pop()
    if (d && ctx.shell.fs.isDir(d)) ctx.shell.cwd = d
    return 0
  }
}

const whoami: CommandDef = {
  names: ['whoami'],
  summary: 'Имя текущего пользователя.',
  usage: 'Вывод имени текущего пользователя в формате компьютер\\пользователь.\n\nWHOAMI [/USER | /GROUPS]',
  run(ctx) {
    const name = `${ctx.shell.computer.toLowerCase()}\\${ctx.shell.user}`
    if (ctx.args[0]?.toLowerCase() === '/user') {
      ctx.out('')
      ctx.out('СВЕДЕНИЯ О ПОЛЬЗОВАТЕЛЕ')
      ctx.out('-----------------------')
      ctx.out('')
      ctx.out('Пользователь           SID')
      ctx.out('====================== =============================================')
      ctx.out(`${name.padEnd(22)} S-1-5-21-3623811015-3361044348-30300820-1001`)
      return 0
    }
    if (ctx.args[0]?.toLowerCase() === '/groups') {
      const adm = ctx.shell.sys.admin
      ctx.out('')
      ctx.out('СВЕДЕНИЯ О ГРУППАХ')
      ctx.out('------------------')
      ctx.out('')
      ctx.out('Группа                                     Тип           Атрибуты')
      ctx.out('========================================== ============= ========================================')
      ctx.out('Все                                        Хорошо известная группа Обязательная группа, Включены по умолчанию')
      ctx.out(`BUILTIN\\Администраторы                     Псевдоним     ${adm ? 'Обязательная группа, Включены по умолчанию, Владелец группы' : 'Группа используется только для запрета'}`)
      ctx.out('BUILTIN\\Пользователи                       Псевдоним     Обязательная группа, Включены по умолчанию')
      ctx.out(`Обязательная метка\\${adm ? 'Высокий' : 'Средний'} обязательный уровень Метка`)
      return 0
    }
    ctx.out(name)
    return 0
  }
}

const hostname: CommandDef = {
  names: ['hostname'],
  summary: 'Имя компьютера.',
  usage: 'Вывод имени компьютера.\n\nHOSTNAME',
  run(ctx) { ctx.out(ctx.shell.computer); return 0 }
}

/** TASKLIST/TASKKILL /FI filters. null when the filter is not understood. */
export function filterProcs(list: Process[], f: string): Process[] | null {
  const m = /^imagename\s+eq\s+(.+)$/i.exec(f)
  const mem = /^memusage\s+(gt|lt|ge|le)\s+(\d+)$/i.exec(f)
  const pidF = /^pid\s+eq\s+(\d+)$/i.exec(f)
  const st = /^status\s+eq\s+(.+)$/i.exec(f)
  if (m) { const re = new RegExp('^' + m[1].trim().replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i'); return list.filter(p => re.test(p.name)) }
  if (mem) {
    const n = +mem[2]
    const op = mem[1].toLowerCase()
    return list.filter(p => op === 'gt' ? p.memKb > n : op === 'lt' ? p.memKb < n : op === 'ge' ? p.memKb >= n : p.memKb <= n)
  }
  if (pidF) return list.filter(p => p.pid === +pidF[1])
  if (st) return list.filter(p => (p.hung ? 'not responding' : 'running') === st[1].trim().toLowerCase())
  return null
}

const tasklist: CommandDef = {
  names: ['tasklist'],
  summary: 'Список запущенных процессов.',
  usage: [
    'Вывод списка запущенных процессов.',
    '',
    'TASKLIST [/FI фильтр]',
    '',
    '  /FI "IMAGENAME eq notepad.exe"   только процессы с таким именем.',
    '  /FI "MEMUSAGE gt 100000"         больше 100 000 КБ памяти (gt больше, lt меньше).',
    '  /FI "STATUS eq not responding"   зависшие программы.',
    '  /FI "PID eq 4120"                процесс с таким номером.',
    '',
    'Удобно вместе с FIND: tasklist | find "chrome"'
  ].join('\n'),
  run(ctx) {
    let list = ctx.shell.processes
    const fi = ctx.args.findIndex(a => a.toLowerCase() === '/fi')
    if (fi >= 0) {
      const f = (ctx.args[fi + 1] ?? '').trim()
      const r = filterProcs(list, f)
      if (!r) { ctx.err('ОШИБКА: Недопустимый аргумент или параметр - "' + f + '".'); return 1 }
      list = r
      if (!list.length) { ctx.out('ИНФОРМАЦИЯ: Задачи, отвечающие заданным критериям, отсутствуют.'); return 0 }
    }
    ctx.out('')
    ctx.out('Имя образа                     PID Имя сессии          № сеанса       Память')
    ctx.out('========================= ======== ================ =========== ============')
    for (const p of list) {
      ctx.out(`${p.name.padEnd(25)} ${String(p.pid).padStart(8)} ${p.session.padEnd(16)} ${String(p.session === 'Console' ? 1 : 0).padStart(11)} ${(groupDigits(p.memKb) + ' КБ').padStart(12)}`)
    }
    return 0
  }
}

const taskkill: CommandDef = {
  names: ['taskkill'],
  summary: 'Завершение процесса.',
  usage: [
    'Завершение одного или нескольких процессов.',
    '',
    'TASKKILL [/F] [/T] { /IM имя_образа | /PID номер | /FI "фильтр" }',
    '',
    '  /IM   Имя процесса, например notepad.exe.',
    '  /PID  Номер процесса из TASKLIST.',
    '  /F    Принудительное завершение (для зависших программ).',
    '  /T    Вместе со всеми дочерними процессами.',
    '  /FI   Фильтр как у TASKLIST, например "STATUS eq not responding".'
  ].join('\n'),
  run(ctx) {
    const sh = ctx.shell
    const a = ctx.args.map(x => x.toLowerCase())
    const im = a.indexOf('/im')
    const pid = a.indexOf('/pid')
    const fi = a.indexOf('/fi')
    if (im < 0 && pid < 0 && fi < 0) { ctx.err('ОШИБКА: Неверный синтаксис. Требуется параметр /IM или /PID.'); return 1 }
    let victims = sh.processes
    if (fi >= 0) {
      const r = filterProcs(victims, (ctx.args[fi + 1] ?? '').trim())
      if (!r) { ctx.err('ОШИБКА: Недопустимый аргумент или параметр - "' + (ctx.args[fi + 1] ?? '') + '".'); return 1 }
      victims = r
      if (!victims.length) { ctx.out('ИНФОРМАЦИЯ: Задачи, отвечающие заданным критериям, отсутствуют.'); return 0 }
    }
    if (im >= 0) {
      const re = new RegExp('^' + ctx.args[im + 1]?.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i')
      victims = victims.filter(p => re.test(p.name))
      if (!victims.length) { ctx.err(msg.processNotFound(ctx.args[im + 1] ?? '')); return 128 }
    } else if (pid >= 0) {
      const n = parseInt(ctx.args[pid + 1] ?? '', 10)
      victims = victims.filter(p => p.pid === n)
      if (!victims.length) { ctx.err(`ОШИБКА: процесс "${ctx.args[pid + 1]}" не найден.`); return 128 }
    }
    for (const v of victims) {
      if (['system', 'csrss.exe', 'winlogon.exe'].includes(v.name.toLowerCase())) {
        ctx.err(`ОШИБКА: не удается завершить процесс "${v.name}" с PID ${v.pid}.\nПричина: Отказано в доступе.`)
        continue
      }
      if (v.hung && !a.includes('/f')) {
        ctx.err(`ОШИБКА: не удается завершить процесс "${v.name}" с PID ${v.pid}.\nПричина: Процесс не отвечает. Используйте параметр /F для принудительного завершения.`)
        continue
      }
      sh.processes = sh.processes.filter(p => p !== v)
      sh.sys.conns = sh.sys.conns.filter(c => c.pid !== v.pid)
      ctx.out(msg.processKilled(v.name, v.pid))
    }
    return 0
  }
}

const path: CommandDef = {
  names: ['path'],
  summary: 'Пути поиска исполняемых файлов.',
  usage: 'Вывод или установка путей поиска исполняемых файлов.\n\nPATH [[диск:]путь[;...][;%PATH%]]\nPATH ;   очистить путь поиска.',
  run(ctx) {
    const v = ctx.argsRaw.trim()
    if (!v) { ctx.out(`PATH=${ctx.shell.env.PATH ?? ''}`); return 0 }
    if (v === ';') delete ctx.shell.env.PATH
    else ctx.shell.env.PATH = unquote(v)
    return 0
  }
}

const prompt: CommandDef = {
  names: ['prompt'],
  summary: 'Изменение приглашения командной строки.',
  usage: [
    'Изменение приглашения командной строки.',
    '',
    'PROMPT [текст]',
    '',
    '  $P  текущий диск и путь     $G  знак >',
    '  $D  текущая дата            $T  текущее время',
    '  $N  текущий диск            $_  перевод строки',
    '',
    'PROMPT без параметров возвращает обычное приглашение $P$G.'
  ].join('\n'),
  run(ctx) {
    ctx.shell.env.PROMPT = ctx.argsRaw.trim() || '$P$G'
    return 0
  }
}

const vol: CommandDef = {
  names: ['vol'],
  summary: 'Метка и серийный номер тома.',
  usage: 'Вывод метки и серийного номера тома.\n\nVOL [диск:]',
  run(ctx) {
    const d = (ctx.args[0]?.[0] ?? ctx.shell.cwd[0]).toUpperCase()
    if (!ctx.shell.fs.hasDrive(d)) { ctx.err(msg.noDrive); return 1 }
    ctx.out(` Том в устройстве ${d} не имеет метки.`)
    ctx.out(` Серийный номер тома: ${SERIAL}`)
    return 0
  }
}

const doskey: CommandDef = {
  names: ['doskey'],
  summary: 'История команд.',
  usage: 'Работа с историей команд.\n\nDOSKEY /HISTORY   вывести все введенные команды.\n\nСтрелки вверх и вниз листают историю, F7 в настоящем cmd показывает ее списком.',
  run(ctx) {
    if (ctx.args[0]?.toLowerCase() === '/history') {
      for (const h of ctx.shell.history) ctx.out(h)
    }
    return 0
  }
}

const where: CommandDef = {
  names: ['where'],
  summary: 'Поиск файлов в путях PATH.',
  usage: 'Поиск файлов в текущей папке и в путях из переменной PATH.\n\nWHERE шаблон\n\nПример: where notepad',
  run(ctx) {
    const sh = ctx.shell
    const pat = ctx.args[0]
    if (!pat) { ctx.err('ОШИБКА: Неверный синтаксис. Требуется не менее 1 параметров.'); return 2 }
    const dirs = [sh.cwd, ...(sh.env.PATH ?? '').split(';').filter(Boolean)].map(d => sh.fs.resolve(sh.cwd, d))
    const exts = ['', ...(sh.env.PATHEXT ?? '').split(';').map(e => e.toLowerCase())]
    const found: string[] = []
    for (const d of dirs) {
      for (const e of exts) {
        const p = join(d, pat + e)
        const hits = sh.fs.glob(sh.cwd, p).filter(h => sh.fs.isFile(h))
        for (const h of hits) if (!found.some(f => f.toLowerCase() === h.toLowerCase())) found.push(h)
      }
    }
    if (!found.length) { ctx.err('ИНФОРМАЦИЯ: не удается найти файлы по заданным шаблонам.'); return 1 }
    for (const f of found) ctx.out(f)
    return 0
  }
}

const start: CommandDef = {
  names: ['start'],
  summary: 'Запуск программы в отдельном окне.',
  usage: 'Запуск программы или открытие файла в отдельном окне.\n\nSTART ["заголовок"] программа [параметры]\n\nПример: start notepad',
  run(ctx) {
    const { pos } = parseSwitches(ctx.args)
    const prog = (pos[0] ?? 'cmd').toLowerCase().replace(/\.exe$/, '')
    const known = ['notepad', 'calc', 'mspaint', 'explorer', 'cmd', 'chrome', 'control', 'taskmgr', 'msedge']
    if (!known.includes(prog) && !ctx.shell.fs.glob(ctx.shell.cwd, pos[0] ?? '').length) {
      ctx.err(`Не удается найти "${pos[0]}". Проверьте, правильно ли указано имя, и повторите попытку.`)
      return 9059
    }
    const pid = 6000 + Math.floor(Math.random() * 3000)
    ctx.shell.processes.push({ pid, name: prog + '.exe', memKb: 15_000 + Math.floor(Math.random() * 20_000), session: 'Console' })
    ctx.out(`(тренажёр: запущен ${prog}.exe, PID ${pid})`)
    return 0
  }
}

const pause: CommandDef = {
  names: ['pause'],
  summary: 'Пауза до нажатия клавиши.',
  usage: 'Приостановка выполнения и вывод сообщения.\n\nPAUSE',
  run(ctx) {
    ctx.ask('Для продолжения нажмите любую клавишу . . . ', () => 0)
    return 0
  }
}

const rem: CommandDef = {
  names: ['rem'],
  summary: 'Комментарий в пакетном файле.',
  usage: 'Комментарий в пакетном файле или CONFIG.SYS.\n\nREM [комментарий]',
  run() { return 0 }
}

export const systemCommands: CommandDef[] = [
  help, cls, echo, ver, date, time, set, title, color, pushd, popd, whoami, hostname,
  tasklist, taskkill, path, prompt, vol, doskey, where, start, pause, rem
]
