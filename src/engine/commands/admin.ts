// System and administrator commands: systeminfo, sfc, chkdsk, shutdown, runas, net,
// sc, reg, schtasks, netsh, icacls, robocopy, diskpart. Pure TS.
import type { CommandDef, CommandContext, Shell } from '../shell'
import { formatDate } from '../shell'
import { join, mkDir, wildcardToRegExp, type FsNode } from '../vfs'
import { ADMIN_TITLE, regPath, type Service, type RegValue } from '../sysstate'
import { groupDigits, isYes } from './util'

const denied = (ctx: CommandContext, text = 'Отказано в доступе.') => { ctx.err(text); return 5 }

// ---------- systeminfo ----------

const systeminfo: CommandDef = {
  names: ['systeminfo'],
  summary: 'Сведения о системе: Windows, процессор, память.',
  usage: 'Вывод подробных сведений о компьютере и Windows.\n\nSYSTEMINFO\n\nУдобно фильтровать: systeminfo | find "Память"',
  run(ctx) {
    const sh = ctx.shell
    const row = (k: string, v: string) => ctx.out((k + ':').padEnd(35) + v)
    const hives = sh.sys.reg['hkey_local_machine\\software\\microsoft\\windows nt\\currentversion']?.values
    const boot = new Date()
    boot.setHours(8, 1, 13)
    ctx.out('')
    row('Имя узла', sh.computer)
    row('Название ОС', 'Майкрософт ' + (hives?.ProductName?.data ?? 'Windows 11 Pro'))
    row('Версия ОС', `10.0.${hives?.CurrentBuild?.data ?? '22631'} Н/Д построение ${hives?.CurrentBuild?.data ?? '22631'}`)
    row('Изготовитель ОС', 'Microsoft Corporation')
    row('Параметры ОС', 'Изолированная рабочая станция')
    row('Зарегистрированный владелец', hives?.RegisteredOwner?.data ?? sh.user)
    row('Дата установки', '14.03.2025, 18:22:05')
    row('Время загрузки системы', `${formatDate(boot)}, 08:01:13`)
    row('Изготовитель системы', 'Micro-Star International Co., Ltd.')
    row('Модель системы', 'MS-7C02')
    row('Тип системы', 'x64-based PC')
    row('Процессор(ы)', 'Число процессоров - 1.')
    ctx.out(''.padEnd(35) + '[01]: AMD64 Family 25 Model 33 Stepping 0 AuthenticAMD ~3701 МГц')
    row('Версия BIOS', 'American Megatrends International, LLC. 1.A0, 12.05.2023')
    row('Папка Windows', 'C:\\Windows')
    row('Системная папка', 'C:\\Windows\\system32')
    row('Устройство загрузки', '\\Device\\HarddiskVolume1')
    row('Язык системы', 'ru;Русский')
    row('Часовой пояс', '(UTC+01:00) Амстердам, Берлин, Берн, Вена, Рим, Стокгольм')
    row('Полный объем физической памяти', '16 310 МБ')
    row('Доступная физическая память', '8 914 МБ')
    row('Виртуальная память: макс. размер', '18 742 МБ')
    row('Виртуальная память: доступна', '9 301 МБ')
    row('Расположение файла подкачки', 'C:\\pagefile.sys')
    row('Домен', 'WORKGROUP')
    row('Исправление(я)', 'Число установленных исправлений - 3.')
    ctx.out(''.padEnd(35) + '[01]: KB5031274')
    ctx.out(''.padEnd(35) + '[02]: KB5046633')
    ctx.out(''.padEnd(35) + '[03]: KB5044620')
    row('Сетевые адаптеры', 'Число сетевых адаптеров - 1.')
    ctx.out(''.padEnd(35) + '[01]: Realtek PCIe GbE Family Controller')
    ctx.out(''.padEnd(35) + `      Состояние: ${sh.netUp ? 'Подключен' : 'Носитель отключен'}`)
    return 0
  }
}

// ---------- sfc ----------

const sfc: CommandDef = {
  names: ['sfc'],
  summary: 'Проверка и восстановление системных файлов.',
  usage: [
    'Проверка целостности системных файлов Windows и замена поврежденных.',
    '',
    'SFC [/SCANNOW] [/VERIFYONLY]',
    '',
    '  /SCANNOW     Проверить все защищенные файлы и восстановить поврежденные.',
    '  /VERIFYONLY  Только проверить, ничего не исправляя.',
    '',
    'Нужны права администратора.'
  ].join('\n'),
  run(ctx) {
    const a = ctx.args[0]?.toLowerCase()
    if (a !== '/scannow' && a !== '/verifyonly') { ctx.out(sfc.usage); return 1 }
    if (!ctx.shell.sys.admin) {
      ctx.err('Для использования программы проверки системных файлов необходимы права администратора и запуск сеанса консоли.')
      return 5
    }
    const sys = ctx.shell.sys
    ctx.out('')
    ctx.out('Начато сканирование системы.  Этот процесс может занять некоторое время.')
    ctx.out('')
    ctx.out('Начало стадии проверки при сканировании системы.')
    ctx.out('Проверка 100% завершена.')
    ctx.out('')
    if (!sys.corrupt.length) { ctx.out('Защита ресурсов Windows не обнаружила нарушений целостности.'); return 0 }
    if (a === '/verifyonly') {
      ctx.out('Программа защиты ресурсов Windows обнаружила нарушения целостности.')
      ctx.out('Подробные сведения см. в файле CBS.Log windir\\Logs\\CBS\\CBS.log.')
      return 1
    }
    for (const p of sys.corrupt) {
      try { ctx.shell.fs.writeFile(p, 'MZ') } catch { /* folder is gone: skip */ }
    }
    sys.corrupt = []
    ctx.out('Программа защиты ресурсов Windows обнаружила поврежденные файлы и успешно их восстановила.')
    ctx.out('Подробные сведения см. в файле CBS.Log windir\\Logs\\CBS\\CBS.log.')
    return 0
  }
}

// ---------- chkdsk ----------

const chkdsk: CommandDef = {
  names: ['chkdsk'],
  summary: 'Проверка диска на ошибки.',
  usage: [
    'Проверка диска и вывод отчета.',
    '',
    'CHKDSK [том:] [/F] [/R] [/SCAN]',
    '',
    '  том:   Буква диска, например C: или E:.',
    '  /F     Исправить ошибки на диске.',
    '  /R     Найти поврежденные секторы и восстановить данные (включает /F).',
    '  /SCAN  Проверка без отключения тома.',
    '',
    'Нужны права администратора.'
  ].join('\n'),
  run(ctx) {
    const sh = ctx.shell
    if (!sh.sys.admin) {
      ctx.err('Отказано в доступе, так как у вас недостаточно привилегий.')
      ctx.err('Вызовите эту служебную программу, запущенную в режиме с повышенными привилегиями.')
      return 5
    }
    const vol = (ctx.args.find(x => /^[a-z]:$/i.test(x)) ?? sh.cwd.slice(0, 2)).toUpperCase()
    const v = sh.sys.volumes.find(x => x.letter === vol[0])
    if (!v) { ctx.err('Не удается открыть том для прямого доступа.'); return 3 }
    const fix = ctx.args.some(x => /^\/[fr]$/i.test(x))
    const report = () => {
      ctx.out(`Тип файловой системы: ${v.fs}.`)
      if (v.label) ctx.out(`Метка тома: ${v.label}.`)
      ctx.out('')
      ctx.out('Этап 1. Проверка базовой структуры файловой системы...')
      ctx.out('Этап 2. Проверка связей имен файлов...')
      ctx.out('Этап 3. Проверка дескрипторов безопасности...')
      ctx.out('')
    }
    if (fix && vol === 'C:') {
      ctx.out('Тип файловой системы: NTFS.')
      ctx.ask('Невозможно выполнить команду Chkdsk, так как указанный том используется другим процессом. Следует ли выполнить проверку этого тома при следующей перезагрузке системы? [Y(да)/N(нет)] ', (ans, io) => {
        if (isYes(ans)) { sh.sys.chkdskPending = true; io.out('Этот том будет проверен при следующей перезагрузке системы.'); return 0 }
        return 1
      })
      return 0
    }
    report()
    if (sh.sys.badSectors && v.letter === (sh.sys.badVolume ?? 'E')) {
      if (fix) {
        sh.sys.badSectors = false
        ctx.out('Windows исправила ошибки в файловой системе.')
        ctx.out('Дальнейшие действия не требуются.')
        return 0
      }
      ctx.out('Windows обнаружила проблемы в файловой системе.')
      ctx.out('Запустите CHKDSK с параметром /F (исправление), чтобы исправить их.')
      return 1
    }
    ctx.out('Windows проверила файловую систему и не обнаружила проблем.')
    ctx.out('Дальнейшие действия не требуются.')
    return 0
  }
}

// ---------- shutdown ----------

const shutdown: CommandDef = {
  names: ['shutdown'],
  summary: 'Выключение и перезагрузка компьютера.',
  usage: [
    'Выключение, перезагрузка или выход из системы.',
    '',
    'SHUTDOWN [/S | /R | /L | /H | /A] [/T секунды] [/C "сообщение"] [/F]',
    '',
    '  /S   Выключить компьютер.',
    '  /R   Перезагрузить.',
    '  /L   Выйти из системы.',
    '  /H   Гибернация.',
    '  /A   Отменить запланированное выключение.',
    '  /T   Через сколько секунд (по умолчанию 30, 0 сразу).',
    '  /C   Сообщение для пользователя.',
    '  /F   Закрыть программы без предупреждения.',
    '',
    'В тренажёре компьютер не выключается по-настоящему.'
  ].join('\n'),
  run(ctx) {
    const sys = ctx.shell.sys
    const a = ctx.args.map(x => x.toLowerCase())
    const has = (k: string) => a.includes('/' + k) || a.includes('-' + k)
    if (has('a')) {
      if (!sys.shutdown) { ctx.err('Не удается прервать завершение работы системы, так как оно не выполнялось.(1116)'); return 1116 }
      sys.shutdown = null
      ctx.out('(тренажёр: выключение отменено)')
      return 0
    }
    if (has('l')) { ctx.out('(тренажёр: здесь произошел бы выход из системы)'); return 0 }
    if (has('h')) { ctx.out('(тренажёр: компьютер ушел бы в гибернацию)'); return 0 }
    const kind = has('r') ? 'перезагрузка' : has('s') ? 'выключение' : null
    if (!kind) { ctx.out(shutdown.usage); return 1 }
    const ti = a.findIndex(x => x === '/t' || x === '-t')
    const t = ti >= 0 ? parseInt(a[ti + 1] ?? '', 10) : 30
    if (Number.isNaN(t) || t < 0 || t > 315360000) { ctx.err(`Недопустимое значение для параметра /t.`); return 87 }
    if (sys.shutdown) { ctx.err('Завершение работы системы уже запланировано.(1190)'); return 1190 }
    const ci = a.findIndex(x => x === '/c' || x === '-c')
    const note = ci >= 0 ? ` с сообщением: ${ctx.args[ci + 1] ?? ''}` : ''
    if (t === 0) { ctx.out(`(тренажёр: ${kind} произошло бы прямо сейчас${note})`); return 0 }
    sys.shutdown = `${kind} через ${t} с`
    const min = t >= 60 ? ` (это ${Math.round(t / 60)} мин)` : ''
    ctx.out(`(тренажёр: ${kind} через ${t} с${min}${note}. Отменить: shutdown /a)`)
    return 0
  }
}

// ---------- runas ----------

const runas: CommandDef = {
  names: ['runas'],
  summary: 'Запуск программы от имени другого пользователя.',
  usage: [
    'Запуск программы от имени другого пользователя, например администратора.',
    '',
    'RUNAS /USER:пользователь программа',
    '',
    '  runas /user:Администратор cmd   открыть cmd с правами администратора.',
    '',
    'Обычно проще: правой кнопкой по Командной строке, Запуск от имени администратора.'
  ].join('\n'),
  run(ctx) {
    const sh = ctx.shell
    const u = ctx.args.find(x => /^\/user:/i.test(x))
    const prog = ctx.args.filter(x => !x.startsWith('/')).join(' ')
    if (!u || !prog) { ctx.out(runas.usage); return 1 }
    const name = u.slice(6).replace(/^.*\\/, '')
    const known = name.toLowerCase() === 'administrator' ? sh.sys.accounts[0] : sh.sys.accounts.find(x => x.name.toLowerCase() === name.toLowerCase())
    ctx.ask(`Введите пароль для ${name}: `, (pass, io) => {
      if (!known) { io.err(`RUNAS ERROR: Не удается запустить - ${prog}`); io.err('1326: Неверное имя пользователя или пароль.'); return 1326 }
      if (!pass) { io.err(`RUNAS ERROR: Не удается запустить - ${prog}`); io.err('1327: Ограничение учетной записи. Возможно, причина в пустом пароле.'); return 1327 }
      io.out(`Попытка запуска ${prog} от имени пользователя "${sh.computer}\\${name}" ...`)
      if (/^cmd(\.exe)?$/i.test(prog) && known.admin) {
        sh.sys.admin = true
        sh.title = ADMIN_TITLE
        io.out('(тренажёр: открылось окно администратора, дальше работаем в нем)')
      }
      return 0
    })
    return 0
  }
}

// ---------- services ----------

function findService(sh: Shell, name: string): Service | undefined {
  const n = name.toLowerCase()
  return sh.sys.services.find(s => s.name.toLowerCase() === n || s.display.toLowerCase() === n)
}

const START_CODE = { auto: '2   AUTO_START', demand: '3   DEMAND_START', disabled: '4   DISABLED' } as const

function svcBlock(ctx: CommandContext, s: Service, state?: string) {
  ctx.out('')
  ctx.out(`Имя_службы: ${s.name}`)
  ctx.out(`Выводимое_имя: ${s.display}`)
  ctx.out('        Тип                : 20  WIN32_SHARE_PROCESS')
  ctx.out(`        Состояние          : ${state ?? (s.state === 'RUNNING' ? '4  RUNNING' : '1  STOPPED')}`)
  if (s.state === 'RUNNING') ctx.out(`                                (${s.critical ? 'NOT_STOPPABLE' : 'STOPPABLE'}, NOT_PAUSABLE, ACCEPTS_SHUTDOWN)`)
  ctx.out('        Код_выхода_Win32   : 0  (0x0)')
}

const sc: CommandDef = {
  names: ['sc'],
  summary: 'Управление службами Windows.',
  usage: [
    'Управление службами (фоновыми программами Windows).',
    '',
    'SC query [имя]                 состояние служб',
    'SC qc имя                      настройки службы, тип запуска',
    'SC stop имя                    остановить',
    'SC start имя                   запустить',
    'SC config имя start= тип       тип запуска: auto, demand (вручную), disabled',
    '',
    'После start= обязателен пробел. Остановка, запуск и настройка требуют прав администратора.'
  ].join('\n'),
  run(ctx) {
    const sh = ctx.shell
    const [op0, name] = ctx.args
    const op = op0?.toLowerCase()
    if (!op) { ctx.out(sc.usage); return 1 }
    if ((op === 'query' || op === 'queryex') && !name) {
      for (const s of sh.sys.services.filter(x => x.state === 'RUNNING')) svcBlock(ctx, s)
      return 0
    }
    if (!['query', 'queryex', 'qc', 'stop', 'start', 'config'].includes(op)) { ctx.out(sc.usage); return 1 }
    if (!name) { ctx.out(sc.usage); return 1 }
    const s = findService(sh, name)
    if (!s || s.name.toLowerCase() !== name.toLowerCase()) {
      ctx.err(`[SC] OpenService: ошибка: 1060:`)
      ctx.err('')
      ctx.err('Указанная служба не установлена.')
      return 1060
    }
    if (op === 'query' || op === 'queryex') { svcBlock(ctx, s); return 0 }
    if (op === 'qc') {
      ctx.out('[SC] QueryServiceConfig: успех')
      ctx.out('')
      ctx.out(`Имя_службы: ${s.name}`)
      ctx.out('        Тип                : 20  WIN32_SHARE_PROCESS')
      ctx.out(`        Тип_запуска        : ${START_CODE[s.start]}`)
      ctx.out(`        Двоичный_путь      : ${s.path}`)
      ctx.out(`        Выводимое_имя      : ${s.display}`)
      return 0
    }
    if (!sh.sys.admin) { ctx.err(`[SC] OpenService: ошибка: 5:`); ctx.err(''); ctx.err('Отказано в доступе.'); return 5 }
    if (op === 'stop') {
      if (s.state === 'STOPPED') { ctx.err('[SC] ControlService: ошибка: 1062:'); ctx.err(''); ctx.err('Служба не запущена.'); return 1062 }
      if (s.critical) { ctx.err('[SC] ControlService: ошибка: 1052:'); ctx.err(''); ctx.err('Запрошенный элемент управления недопустим для этой службы.'); return 1052 }
      svcBlock(ctx, s, '3  STOP_PENDING')
      s.state = 'STOPPED'
      return 0
    }
    if (op === 'start') {
      if (s.start === 'disabled') { ctx.err('[SC] StartService: ошибка: 1058:'); ctx.err(''); ctx.err('Невозможно запустить службу, поскольку она отключена или все связанные с ней устройства отключены.'); return 1058 }
      if (s.state === 'RUNNING') { ctx.err('[SC] StartService: ошибка: 1056:'); ctx.err(''); ctx.err('Одна копия службы уже запущена.'); return 1056 }
      s.state = 'RUNNING'
      svcBlock(ctx, s, '2  START_PENDING')
      return 0
    }
    // config
    const i = ctx.args.findIndex(x => /^start=/i.test(x))
    if (i < 0) { ctx.out(sc.usage); return 1 }
    const glued = ctx.args[i].slice(6)
    if (glued) { ctx.err(`[SC] ОШИБКА: после start= нужен пробел. Пример: sc config ${s.name} start= ${glued}`); return 1639 }
    const t = (ctx.args[i + 1] ?? '').toLowerCase()
    if (t !== 'auto' && t !== 'demand' && t !== 'disabled') { ctx.err('[SC] ОШИБКА: тип запуска может быть auto, demand или disabled.'); return 87 }
    s.start = t
    ctx.out('[SC] ChangeServiceConfig: успех')
    return 0
  }
}

// ---------- net ----------

const net: CommandDef = {
  names: ['net'],
  summary: 'Пользователи, группы и службы.',
  usage: [
    'Работа с пользователями, группами и службами.',
    '',
    'NET USER                        список пользователей',
    'NET USER имя                    сведения о пользователе',
    'NET USER имя пароль /ADD        создать пользователя',
    'NET USER имя /DELETE            удалить пользователя',
    'NET USER имя /ACTIVE:YES|NO     включить или отключить',
    'NET LOCALGROUP Администраторы [имя /ADD]   группа и добавление в нее',
    'NET START [служба]              запущенные службы или запуск службы',
    'NET STOP служба                 остановить службу',
    'NET SESSION                     проверка прав администратора',
    '',
    'Изменения требуют прав администратора.'
  ].join('\n'),
  run(ctx) {
    const sh = ctx.shell
    const sys = sh.sys
    const [sub0, ...rest] = ctx.args
    const sub = sub0?.toLowerCase()
    const ok = () => { ctx.out('Команда выполнена успешно.'); ctx.out(''); return 0 }
    const sysErr5 = () => { ctx.err('Системная ошибка 5.'); ctx.err(''); ctx.err('Отказано в доступе.'); ctx.err(''); return 2 }
    const flags = rest.filter(x => x.startsWith('/')).map(x => x.toLowerCase())
    const pos = rest.filter(x => !x.startsWith('/'))
    switch (sub) {
      case 'session':
        if (!sys.admin) return sysErr5()
        ctx.out('Список пуст.')
        ctx.out('')
        return 0
      case 'user': {
        if (!pos.length) {
          ctx.out('')
          ctx.out(`Учетные записи пользователей для \\\\${sh.computer}`)
          ctx.out('')
          ctx.out('-------------------------------------------------------------------------------')
          const names = sys.accounts.map(x => x.name)
          for (let i = 0; i < names.length; i += 3) ctx.out(names.slice(i, i + 3).map(n => n.padEnd(25)).join('').trimEnd())
          return ok()
        }
        const name = pos[0]
        const acc = sys.accounts.find(x => x.name.toLowerCase() === name.toLowerCase())
        const change = flags.length > 0 || pos.length > 1
        if (!change) {
          if (!acc) { ctx.err('Не найдено имя пользователя.'); ctx.err(''); ctx.err('Дополнительные справочные сведения можно получить, введя NET HELPMSG 2221.'); return 2 }
          ctx.out(`Имя пользователя                    ${acc.name}`)
          ctx.out(`Полное имя                          ${acc.full ?? ''}`)
          ctx.out(`Учетная запись активна              ${acc.active ? 'Да' : 'Нет'}`)
          ctx.out(`Членство в локальных группах        ${acc.admin ? '*Администраторы       ' : ''}*Пользователи`)
          return ok()
        }
        if (!sys.admin) return sysErr5()
        if (flags.includes('/add')) {
          if (acc) { ctx.err('Учетная запись уже существует.'); ctx.err(''); return 2 }
          sys.accounts.push({ name, admin: false, active: true })
          return ok()
        }
        if (!acc) { ctx.err('Не найдено имя пользователя.'); ctx.err(''); return 2 }
        if (flags.includes('/delete')) { sys.accounts = sys.accounts.filter(x => x !== acc); return ok() }
        const act = flags.find(f => f.startsWith('/active:'))
        if (act) { acc.active = act.endsWith(':yes'); return ok() }
        return ok() // password change
      }
      case 'localgroup': {
        const g = (pos[0] ?? '').toLowerCase()
        if (!g) { ctx.out(''); ctx.out(`Псевдонимы для \\\\${sh.computer}`); ctx.out(''); ctx.out('-------------------------------------------------------------------------------'); ctx.out('*Администраторы'); ctx.out('*Пользователи'); return ok() }
        const isAdm = g === 'администраторы' || g === 'administrators'
        if (!isAdm && g !== 'пользователи' && g !== 'users') { ctx.err('Указанная локальная группа не существует.'); ctx.err(''); return 2 }
        if (pos[1]) {
          if (!sys.admin) return sysErr5()
          const acc = sys.accounts.find(x => x.name.toLowerCase() === pos[1].toLowerCase())
          if (!acc) { ctx.err('Не найдено имя пользователя.'); return 2 }
          if (isAdm) acc.admin = !flags.includes('/delete')
          return ok()
        }
        ctx.out(`Псевдоним     ${isAdm ? 'Администраторы' : 'Пользователи'}`)
        ctx.out('')
        ctx.out('Члены')
        ctx.out('')
        ctx.out('-------------------------------------------------------------------------------')
        for (const a of sys.accounts.filter(x => isAdm ? x.admin : !x.admin || x.active)) ctx.out(a.name)
        return ok()
      }
      case 'start': {
        if (!pos.length) {
          ctx.out('Запущены следующие службы Windows:')
          ctx.out('')
          for (const s of sys.services.filter(x => x.state === 'RUNNING')) ctx.out('   ' + s.display)
          ctx.out('')
          return ok()
        }
        const s = findService(sh, pos.join(' '))
        if (!s) { ctx.err('Недопустимое имя службы.'); ctx.err(''); ctx.err('Дополнительные справочные сведения можно получить, введя NET HELPMSG 2185.'); return 2 }
        if (!sys.admin) return sysErr5()
        if (s.state === 'RUNNING') { ctx.err('Запрошенная служба уже запущена.'); ctx.err(''); ctx.err('Дополнительные справочные сведения можно получить, введя NET HELPMSG 2182.'); return 2 }
        if (s.start === 'disabled') { ctx.err(`Не удается запустить службу "${s.display}".`); ctx.err(''); ctx.err('Системная ошибка 1058.'); return 2 }
        s.state = 'RUNNING'
        ctx.out(`Служба "${s.display}" запускается.`)
        ctx.out(`Служба "${s.display}" успешно запущена.`)
        ctx.out('')
        return 0
      }
      case 'stop': {
        const s = findService(sh, pos.join(' '))
        if (!s) { ctx.err('Недопустимое имя службы.'); ctx.err(''); return 2 }
        if (!sys.admin) return sysErr5()
        if (s.state === 'STOPPED') { ctx.err(`Служба "${s.display}" не запущена.`); ctx.err(''); return 2 }
        if (s.critical) { ctx.err(`Служба "${s.display}" не может быть остановлена.`); return 2 }
        s.state = 'STOPPED'
        ctx.out(`Служба "${s.display}" останавливается.`)
        ctx.out(`Служба "${s.display}" успешно остановлена.`)
        ctx.out('')
        return 0
      }
      case 'use':
        ctx.out('Новые подключения будут запоминаться.')
        ctx.out('')
        ctx.out('Список пуст.')
        ctx.out('')
        return 0
      default:
        ctx.out(net.usage)
        return 1
    }
  }
}

// ---------- reg ----------

function regKey(sh: Shell, path: string) { return sh.sys.reg[regPath(path).toLowerCase()] }

function subkeys(sh: Shell, path: string): string[] {
  const base = regPath(path).toLowerCase() + '\\'
  const out = new Set<string>()
  for (const [k, v] of Object.entries(sh.sys.reg)) {
    if (!k.startsWith(base)) continue
    const tail = v.path.slice(base.length).split('\\')[0]
    out.add(v.path.slice(0, base.length) + tail)
  }
  return [...out]
}

const reg: CommandDef = {
  names: ['reg'],
  summary: 'Чтение и изменение реестра Windows.',
  usage: [
    'Работа с реестром: базой настроек Windows.',
    '',
    'REG QUERY раздел [/V имя] [/S]',
    'REG ADD раздел /V имя /T тип /D данные [/F]',
    'REG DELETE раздел [/V имя] [/F]',
    'REG EXPORT раздел файл.reg',
    '',
    '  Разделы: HKCU (текущий пользователь), HKLM (весь компьютер, нужен администратор).',
    '  Типы: REG_SZ строка, REG_DWORD число, REG_EXPAND_SZ строка с %переменными%.',
    '  /F  Без вопроса о замене или удалении.'
  ].join('\n'),
  run(ctx) {
    const sh = ctx.shell
    const [op0, key0] = ctx.args
    const op = op0?.toLowerCase()
    if (!op || !key0) { ctx.out(reg.usage); return 1 }
    const path = regPath(key0)
    if (!/^HKEY_(LOCAL_MACHINE|CURRENT_USER|CLASSES_ROOT|USERS)(\\|$)/i.test(path)) { ctx.err('ОШИБКА: Неверный раздел.'); ctx.err('Введите "REG ' + op.toUpperCase() + ' /?" для получения справки по использованию.'); return 1 }
    const a = ctx.args.map(x => x.toLowerCase())
    const val = (k: string) => { const i = a.indexOf(k); return i >= 0 ? ctx.args[i + 1] : undefined }
    const force = a.includes('/f')
    const machine = /^HKEY_LOCAL_MACHINE/i.test(path)
    const showVal = (n: string, v: RegValue) => ctx.out(`    ${n || '(По умолчанию)'}    ${v.type}    ${v.data}`)
    if (op === 'query') {
      const k = regKey(sh, path)
      const subs = subkeys(sh, path)
      if (!k && !subs.length) { ctx.err('ОШИБКА: Не удается найти указанный раздел или параметр реестра.'); return 1 }
      const v = val('/v')
      if (v !== undefined) {
        const entry = k && Object.entries(k.values).find(([n]) => n.toLowerCase() === v.toLowerCase())
        if (!entry) { ctx.err('ОШИБКА: Не удается найти указанный раздел или параметр реестра.'); return 1 }
        ctx.out('')
        ctx.out(k!.path)
        showVal(...entry)
        ctx.out('')
        return 0
      }
      const dump = (p: string, deep: boolean) => {
        const kk = regKey(sh, p)
        ctx.out('')
        ctx.out(kk?.path ?? p)
        for (const [n, v] of Object.entries(kk?.values ?? {})) showVal(n, v)
        const ss = subkeys(sh, p)
        if (deep) for (const s of ss) dump(s, true)
        else { if (ss.length) ctx.out(''); for (const s of ss) ctx.out(s) }
      }
      dump(path, a.includes('/s'))
      ctx.out('')
      return 0
    }
    if (op === 'add' || op === 'delete') {
      if (machine && !sh.sys.admin) { ctx.err('ОШИБКА: Отказано в доступе.'); return 1 }
    }
    if (op === 'add') {
      const lk = path.toLowerCase()
      const name = val('/v') ?? (a.includes('/ve') ? '' : undefined)
      const type = (val('/t') ?? 'REG_SZ').toUpperCase()
      const data = val('/d') ?? ''
      if (!['REG_SZ', 'REG_DWORD', 'REG_EXPAND_SZ', 'REG_QWORD', 'REG_MULTI_SZ', 'REG_BINARY'].includes(type)) { ctx.err('ОШИБКА: Недопустимый тип параметра.'); return 1 }
      if (type === 'REG_DWORD' && !/^(0x[0-9a-f]+|\d+)$/i.test(data)) { ctx.err('ОШИБКА: Недопустимые данные для REG_DWORD: нужно число.'); return 1 }
      const store = () => {
        const k = sh.sys.reg[lk] ?? (sh.sys.reg[lk] = { path, values: {} })
        if (name !== undefined) {
          const old = Object.keys(k.values).find(n => n.toLowerCase() === name.toLowerCase())
          if (old !== undefined) delete k.values[old]
          k.values[name] = { type, data: type === 'REG_DWORD' ? '0x' + (/^0x/i.test(data) ? parseInt(data, 16) : +data).toString(16) : data }
        }
        return 0
      }
      const exists = name !== undefined && sh.sys.reg[lk] && Object.keys(sh.sys.reg[lk].values).some(n => n.toLowerCase() === name.toLowerCase())
      if (exists && !force) {
        ctx.ask(`Параметр ${name || '(По умолчанию)'} уже существует, перезаписать (Yes/No)? `, (ans, io) => {
          if (!isYes(ans)) { io.out('Операция отменена.'); return 1 }
          store(); io.out('Операция успешно завершена.'); return 0
        })
        return 0
      }
      store()
      ctx.out('Операция успешно завершена.')
      return 0
    }
    if (op === 'delete') {
      const k = regKey(sh, path)
      const v = val('/v')
      const lk = path.toLowerCase()
      if (!k && !subkeys(sh, path).length) { ctx.err('ОШИБКА: Не удается найти указанный раздел или параметр реестра.'); return 1 }
      const del = () => {
        if (v !== undefined) {
          const n = k && Object.keys(k.values).find(x => x.toLowerCase() === v.toLowerCase())
          if (n === undefined || !k) return false
          delete k.values[n]
          return true
        }
        for (const key of Object.keys(sh.sys.reg)) if (key === lk || key.startsWith(lk + '\\')) delete sh.sys.reg[key]
        return true
      }
      if (v !== undefined && !(k && Object.keys(k.values).some(x => x.toLowerCase() === v.toLowerCase()))) { ctx.err('ОШИБКА: Не удается найти указанный раздел или параметр реестра.'); return 1 }
      if (!force) {
        ctx.ask(v !== undefined ? `Удалить параметр реестра ${v} (Yes/No)? ` : `Безвозвратно удалить раздел реестра ${path} (Yes/No)? `, (ans, io) => {
          if (!isYes(ans)) return 1
          del(); io.out('Операция успешно завершена.'); return 0
        })
        return 0
      }
      del()
      ctx.out('Операция успешно завершена.')
      return 0
    }
    if (op === 'export') {
      const file = ctx.args[2]
      if (!file) { ctx.out(reg.usage); return 1 }
      const lk = path.toLowerCase()
      const parts = Object.entries(sh.sys.reg).filter(([k]) => k === lk || k.startsWith(lk + '\\'))
      if (!parts.length) { ctx.err('ОШИБКА: Не удается найти указанный раздел или параметр реестра.'); return 1 }
      const text = ['Windows Registry Editor Version 5.00', ''].concat(...parts.map(([, v]) => [`[${v.path}]`, ...Object.entries(v.values).map(([n, x]) => `"${n}"=${x.type === 'REG_DWORD' ? 'dword:' + parseInt(x.data, 16).toString(16).padStart(8, '0') : '"' + x.data.replace(/\\/g, '\\\\') + '"'}`), ''])).join('\r\n')
      sh.fs.writeFile(sh.resolve(file), text)
      ctx.out('Операция успешно завершена.')
      return 0
    }
    ctx.out(reg.usage)
    return 1
  }
}

// ---------- schtasks ----------

const SC_NAMES: Record<string, string> = { once: 'однократно', daily: 'ежедневно', weekly: 'еженедельно', monthly: 'ежемесячно', onlogon: 'при входе в систему', onstart: 'при запуске системы', minute: 'каждую минуту', hourly: 'ежечасно', onidle: 'при простое' }

const schtasks: CommandDef = {
  names: ['schtasks'],
  summary: 'Задачи по расписанию.',
  usage: [
    'Планировщик заданий: запуск команд по расписанию.',
    '',
    'SCHTASKS /CREATE /TN имя /TR "команда" /SC расписание [/ST ЧЧ:ММ] [/MO число] [/F]',
    'SCHTASKS /QUERY [/TN имя]',
    'SCHTASKS /RUN /TN имя',
    'SCHTASKS /CHANGE /TN имя /DISABLE | /ENABLE',
    'SCHTASKS /DELETE /TN имя [/F]',
    '',
    '  /SC   once, daily, weekly, monthly, minute, hourly, onlogon, onstart',
    '  /ST   время запуска, например 09:00',
    '  /MO   период: /SC minute /MO 15 каждые 15 минут',
    '  /F    без вопросов'
  ].join('\n'),
  run(ctx) {
    const sh = ctx.shell
    const sys = sh.sys
    const a = ctx.args.map(x => x.toLowerCase())
    const val = (k: string) => { const i = a.indexOf(k); return i >= 0 ? ctx.args[i + 1] : undefined }
    const op = a[0]
    const tn = val('/tn')
    const find = () => tn ? sys.tasks.find(t => t.name.toLowerCase() === tn.replace(/^\\/, '').toLowerCase()) : undefined
    const notFound = () => { ctx.err('ОШИБКА: Системе не удается найти указанный файл.'); return 1 }
    const next = (t: { schedule: string; time: string }) => {
      if (/вход|запуск|простое/.test(t.schedule)) return 'Н/Д'
      const d = new Date()
      d.setDate(d.getDate() + 1)
      return `${formatDate(d)} ${t.time}:00`
    }
    if (op === '/query') {
      const list = tn ? [find()].filter(Boolean) as typeof sys.tasks : sys.tasks
      if (tn && !list.length) return notFound()
      ctx.out('')
      ctx.out('Папка: \\')
      ctx.out('Имя задачи                               Время следующего запуска Состояние')
      ctx.out('======================================== ======================== ===============')
      for (const t of list) ctx.out(`${t.name.slice(0, 40).padEnd(40)} ${next(t).padEnd(24)} ${t.enabled ? 'Готово' : 'Отключено'}`)
      return 0
    }
    if (op === '/create') {
      const tr = val('/tr')
      const scv = val('/sc')?.toLowerCase()
      if (!tn) { ctx.err('ОШИБКА: Неверный синтаксис. Требуется параметр /TN.'); return 1 }
      if (!scv) { ctx.err('ОШИБКА: Неверный синтаксис. Требуется параметр /SC.'); return 1 }
      if (!tr) { ctx.err('ОШИБКА: Неверный синтаксис. Требуется параметр /TR.'); return 1 }
      if (!SC_NAMES[scv]) { ctx.err(`ОШИБКА: Недопустимое значение для параметра /SC.`); return 1 }
      if (scv === 'onstart' && !sys.admin) { ctx.err('ОШИБКА: Отказано в доступе.'); return 1 }
      const st = val('/st') ?? '00:00'
      if (!/^\d{1,2}:\d\d$/.test(st)) { ctx.err('ОШИБКА: Неверное значение времени начала для /ST: нужно ЧЧ:ММ.'); return 1 }
      const mo = val('/mo')
      const task = { name: tn.replace(/^\\/, ''), run: tr, schedule: SC_NAMES[scv] + (mo ? ` (каждые ${mo})` : ''), time: st.padStart(5, '0'), enabled: true }
      const save = (io: { out: (t: string) => void }) => {
        sys.tasks = sys.tasks.filter(t => t.name.toLowerCase() !== task.name.toLowerCase())
        sys.tasks.push(task)
        io.out(`УСПЕХ: Запланированная задача "${task.name}" успешно создана.`)
        return 0
      }
      if (find() && !a.includes('/f')) {
        ctx.ask(`ПРЕДУПРЕЖДЕНИЕ: задача "${task.name}" уже существует. Заменить ее (Y/N)? `, (ans, io) => isYes(ans) ? save(io) : (io.out(`ЗАМЕЧАНИЕ: создание задачи "${task.name}" пропущено.`), 0))
        return 0
      }
      return save(ctx)
    }
    if (!tn) { ctx.out(schtasks.usage); return 1 }
    const t = find()
    if (!t) return notFound()
    if (op === '/run') {
      ctx.out(`УСПЕХ: Попытка выполнения запланированной задачи "${t.name}".`)
      const cmd = t.run.replace(/^"([^"]+)"$/, '$1')
      const r = sh.execLine(cmd)
      t.lastResult = sh.errorlevel
      void r
      return 0
    }
    if (op === '/change') {
      if (a.includes('/disable')) t.enabled = false
      else if (a.includes('/enable')) t.enabled = true
      else { ctx.err('ОШИБКА: Неверный синтаксис. Укажите параметр для изменения.'); return 1 }
      ctx.out(`УСПЕХ: Параметры запланированной задачи "${t.name}" успешно изменены.`)
      return 0
    }
    if (op === '/delete') {
      const del = (io: { out: (t: string) => void }) => {
        sys.tasks = sys.tasks.filter(x => x !== t)
        io.out(`УСПЕХ: Запланированная задача "${t.name}" успешно удалена.`)
        return 0
      }
      if (!a.includes('/f')) {
        ctx.ask(`ПРЕДУПРЕЖДЕНИЕ: Вы уверены, что хотите удалить задачу "${t.name}" (Y/N)? `, (ans, io) => isYes(ans) ? del(io) : (io.out(`ЗАМЕЧАНИЕ: задача "${t.name}" не удалена.`), 0))
        return 0
      }
      return del(ctx)
    }
    ctx.out(schtasks.usage)
    return 1
  }
}

// ---------- netsh ----------

const WIFI: Record<string, string> = { 'FRITZ!Box 7590 HK': '7431-9902-5518-2264', 'Kafe_Free': 'coffee2026', 'Mama_5G': 'Sunflower#88' }

const netsh: CommandDef = {
  names: ['netsh'],
  summary: 'Настройка сети и брандмауэра.',
  usage: [
    'Настройка сети, Wi-Fi и брандмауэра Windows.',
    '',
    'NETSH INTERFACE SHOW INTERFACE',
    'NETSH INTERFACE SET INTERFACE name="Ethernet" admin=disable|enable',
    'NETSH WLAN SHOW PROFILES',
    'NETSH WLAN SHOW PROFILE name="сеть" key=clear',
    'NETSH ADVFIREWALL SHOW ALLPROFILES STATE',
    'NETSH ADVFIREWALL SET ALLPROFILES STATE on|off',
    'NETSH ADVFIREWALL FIREWALL ADD RULE name="имя" dir=in action=allow protocol=TCP localport=8080',
    'NETSH ADVFIREWALL FIREWALL SHOW RULE name="имя" | name=all',
    'NETSH ADVFIREWALL FIREWALL DELETE RULE name="имя"',
    '',
    'Изменения требуют прав администратора.'
  ].join('\n'),
  run(ctx) {
    const sh = ctx.shell
    const sys = sh.sys
    const words = ctx.args.filter(x => !x.includes('=')).map(x => x.toLowerCase())
    const kv: Record<string, string> = {}
    for (const x of ctx.args) { const i = x.indexOf('='); if (i > 0) kv[x.slice(0, i).toLowerCase()] = x.slice(i + 1) }
    const w = words.join(' ')
    const elev = () => { ctx.err('Для запрошенной операции требуется повышение прав (Запуск от имени администратора).'); return 1 }
    const okk = () => { ctx.out('ОК.'); ctx.out(''); return 0 }
    if (w === 'interface show interface') {
      ctx.out('')
      ctx.out('Состояние адм.  Состояние     Тип              Имя интерфейса')
      ctx.out('---------------------------------------------------------------------')
      ctx.out(`${sh.netUp ? 'Разрешен' : 'Запрещен'}        ${sh.netUp ? 'Подключен ' : 'Отключен  '}    Выделенный       Ethernet`)
      ctx.out('Разрешен        Отключен      Выделенный       Wi-Fi')
      ctx.out('')
      return 0
    }
    if (w === 'interface set interface') {
      if (!sys.admin) return elev()
      const adm = (kv.admin ?? '').toLowerCase()
      if (!/^ethernet$/i.test(kv.name ?? '')) { ctx.err('Интерфейс с таким именем не зарегистрирован в маршрутизаторе.'); return 1 }
      if (adm !== 'enable' && adm !== 'disable' && adm !== 'enabled' && adm !== 'disabled') { ctx.out(netsh.usage); return 1 }
      sh.netUp = adm.startsWith('enable')
      ctx.out('')
      return 0
    }
    if (w === 'wlan show profiles') {
      ctx.out('')
      ctx.out('Профили на интерфейсе Wi-Fi:')
      ctx.out('')
      ctx.out('Профили групповой политики (только чтение)')
      ctx.out('---------------------------------')
      ctx.out('    <нет>')
      ctx.out('')
      ctx.out('Профили пользователей')
      ctx.out('-------------------')
      for (const n of Object.keys(WIFI)) ctx.out(`    Все профили пользователей     : ${n}`)
      ctx.out('')
      return 0
    }
    if (w === 'wlan show profile') {
      const name = Object.keys(WIFI).find(n => n.toLowerCase() === (kv.name ?? '').toLowerCase())
      if (!name) { ctx.err(`Профиль "${kv.name ?? ''}" не найден в системе.`); return 1 }
      ctx.out('')
      ctx.out(`Профиль ${name} на интерфейсе Wi-Fi:`)
      ctx.out('=======================================================================')
      ctx.out('')
      ctx.out('Параметры безопасности')
      ctx.out('-----------------')
      ctx.out('    Проверка подлинности   : WPA2-Personal')
      ctx.out('    Шифр                   : CCMP')
      ctx.out('    Ключ безопасности      : Присутствует')
      if ((kv.key ?? '').toLowerCase() === 'clear' && sys.admin) ctx.out(`    Содержимое ключа       : ${WIFI[name]}`)
      ctx.out('')
      return 0
    }
    if (w === 'advfirewall show allprofiles' || w === 'advfirewall show allprofiles state') {
      for (const p of ['домена', 'частного', 'общего']) {
        ctx.out('')
        ctx.out(`Параметры профиля ${p}:`)
        ctx.out('----------------------------------------------------------------------')
        ctx.out(`Состояние                             ${sys.firewall ? 'ВКЛЮЧИТЬ' : 'ОТКЛЮЧИТЬ'}`)
      }
      ctx.out('')
      return okk()
    }
    if (w === 'advfirewall set allprofiles state on' || w === 'advfirewall set allprofiles state off') {
      if (!sys.admin) return elev()
      sys.firewall = w.endsWith('on')
      return okk()
    }
    if (w.startsWith('advfirewall firewall')) {
      const sub = w.slice('advfirewall firewall '.length)
      const name = kv.name
      if (sub === 'show rule') {
        if (!name) { ctx.out(netsh.usage); return 1 }
        const list = name.toLowerCase() === 'all' ? sys.rules : sys.rules.filter(r => r.name.toLowerCase() === name.toLowerCase())
        if (!list.length) { ctx.err('Нет правил, соответствующих указанным условиям.'); return 1 }
        for (const r of list) {
          ctx.out('')
          ctx.out(`Имя правила:                          ${r.name}`)
          ctx.out('----------------------------------------------------------------------')
          ctx.out('Включено:                             Да')
          ctx.out(`Направление:                          ${r.dir === 'in' ? 'Вход' : 'Выход'}`)
          ctx.out(`Действие:                             ${r.action === 'allow' ? 'Разрешить' : 'Блокировать'}`)
          ctx.out(`Протокол:                             ${r.protocol}`)
          if (r.port) ctx.out(`Локальный порт:                       ${r.port}`)
          if (r.program) ctx.out(`Программа:                            ${r.program}`)
        }
        return okk()
      }
      if (!sys.admin) return elev()
      if (sub === 'add rule') {
        const dir = (kv.dir ?? '').toLowerCase()
        const action = (kv.action ?? '').toLowerCase()
        if (!name || (dir !== 'in' && dir !== 'out') || (action !== 'allow' && action !== 'block')) {
          ctx.err('Указано недостаточно параметров: нужны name, dir=in|out и action=allow|block.')
          return 1
        }
        if (kv.localport && !kv.protocol) { ctx.err('Указанное значение недопустимо: для localport нужен protocol=TCP или UDP.'); return 1 }
        sys.rules.push({ name, dir, action, protocol: (kv.protocol ?? 'Любой').toUpperCase(), port: kv.localport, program: kv.program })
        return okk()
      }
      if (sub === 'delete rule') {
        if (!name) { ctx.out(netsh.usage); return 1 }
        const n = sys.rules.filter(r => r.name.toLowerCase() === name.toLowerCase()).length
        if (!n) { ctx.err('Нет правил, соответствующих указанным условиям.'); return 1 }
        sys.rules = sys.rules.filter(r => r.name.toLowerCase() !== name.toLowerCase())
        ctx.out('')
        ctx.out(`Удалено правил: ${n}.`)
        return okk()
      }
    }
    ctx.out('Следующая команда не найдена: ' + ctx.argsRaw.trim() + '.')
    return 1
  }
}

// ---------- icacls ----------

const BUILTIN: Record<string, string> = {
  'все': 'Все', 'everyone': 'Все',
  'пользователи': 'BUILTIN\\Пользователи', 'users': 'BUILTIN\\Пользователи',
  'администраторы': 'BUILTIN\\Администраторы', 'administrators': 'BUILTIN\\Администраторы',
  'система': 'NT AUTHORITY\\СИСТЕМА', 'system': 'NT AUTHORITY\\СИСТЕМА'
}

function account(sh: Shell, name: string): string | null {
  const n = name.replace(/^.*\\/, '').toLowerCase()
  if (BUILTIN[n]) return BUILTIN[n]
  const acc = sh.sys.accounts.find(a => a.name.toLowerCase() === n)
  return acc ? `${sh.computer}\\${acc.name}` : null
}

const protectedPath = (p: string) => /^C:\\(Windows|Program Files)(\\|$)/i.test(p)

export function aclOf(sh: Shell, path: string): string[] {
  const key = path.toLowerCase()
  const own = sh.sys.acl[key] ?? []
  const inherited = sh.sys.noInherit.includes(key) ? [] : protectedPath(path)
    ? ['NT SERVICE\\TrustedInstaller:(I)(F)', 'NT AUTHORITY\\СИСТЕМА:(I)(M)', 'BUILTIN\\Администраторы:(I)(M)', 'BUILTIN\\Пользователи:(I)(RX)']
    : ['NT AUTHORITY\\СИСТЕМА:(I)(F)', 'BUILTIN\\Администраторы:(I)(F)', `${sh.computer}\\${sh.user}:(I)(F)`]
  return [...own.filter(e => e.includes('(DENY)')), ...own.filter(e => !e.includes('(DENY)')), ...inherited]
}

const icacls: CommandDef = {
  names: ['icacls'],
  summary: 'Права доступа к файлам и папкам.',
  usage: [
    'Просмотр и изменение прав доступа (кто может читать и менять файл).',
    '',
    'ICACLS путь                               показать права',
    'ICACLS путь /GRANT пользователь:(права)   выдать права',
    'ICACLS путь /DENY пользователь:(права)    запретить',
    'ICACLS путь /REMOVE пользователь          убрать явные права',
    'ICACLS путь /INHERITANCE:R                отключить наследование',
    'ICACLS путь /RESET                        вернуть права по умолчанию',
    '',
    '  Права: F полный доступ, M изменение, RX чтение и запуск, R чтение, W запись.',
    '  (I) в выводе значит, что право унаследовано от папки выше.'
  ].join('\n'),
  run(ctx) {
    const sh = ctx.shell
    const sys = sh.sys
    const target = ctx.args[0]
    if (!target || target.startsWith('/')) { ctx.out(icacls.usage); return 1 }
    const path = sh.resolve(target)
    const summary = (ok: number, bad: number) => { ctx.out(''); ctx.out(`Успешно обработано ${ok} файлов; не удалось обработать ${bad} файлов`) }
    if (!sh.fs.get(path)) { ctx.err(`${path}: Не удается найти указанный файл.`); summary(0, 1); return 2 }
    const key = path.toLowerCase()
    const ops = ctx.args.slice(1)
    if (!ops.length) {
      const list = aclOf(sh, path)
      const pad = ' '.repeat(path.length + 1)
      list.forEach((e, i) => ctx.out((i ? pad : path + ' ') + e))
      if (!list.length) ctx.out(path)
      summary(1, 0)
      return 0
    }
    if (protectedPath(path) && !sys.admin) { ctx.err(`${path}: Отказано в доступе.`); summary(0, 1); return 5 }
    const own = [...(sys.acl[key] ?? [])]
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i].toLowerCase()
      if (op === '/t' || op === '/c' || op === '/q') continue
      if (op === '/reset') { own.length = 0; delete sys.acl[key]; sys.noInherit = sys.noInherit.filter(x => x !== key); continue }
      if (op.startsWith('/inheritance:')) {
        const m = op.slice(13)
        if (m === 'r') { if (!sys.noInherit.includes(key)) sys.noInherit.push(key) }
        else if (m === 'd') {
          for (const e of aclOf(sh, path).filter(x => x.includes('(I)'))) own.push(e.replace('(I)', ''))
          if (!sys.noInherit.includes(key)) sys.noInherit.push(key)
        } else if (m === 'e') sys.noInherit = sys.noInherit.filter(x => x !== key)
        else { ctx.err(`Недопустимый параметр: "${ops[i]}"`); return 87 }
        continue
      }
      const spec = ops[i + 1]
      if (!spec) { ctx.err(`Отсутствует параметр для "${ops[i]}"`); return 87 }
      i++
      if (op.startsWith('/remove')) {
        const acc = account(sh, spec)
        if (!acc) { ctx.err('Сопоставление между именами учетных записей и идентификаторами безопасности не было выполнено.'); summary(0, 1); return 1332 }
        const keep = own.filter(e => !e.toLowerCase().startsWith(acc.toLowerCase() + ':'))
        own.length = 0
        own.push(...keep)
        continue
      }
      if (op.startsWith('/grant') || op === '/deny') {
        const m = /^(.+?):((?:\([^)]*\)|[A-Za-z,]+)+)$/.exec(spec)
        if (!m) { ctx.err(`Недопустимый параметр: "${spec}"`); return 87 }
        const acc = account(sh, m[1])
        if (!acc) { ctx.err('Сопоставление между именами учетных записей и идентификаторами безопасности не было выполнено.'); summary(0, 1); return 1332 }
        const perms = m[2].includes('(') ? m[2].toUpperCase() : `(${m[2].toUpperCase()})`
        const entry = `${acc}:${op === '/deny' ? '(DENY)' : ''}${perms}`
        const replace = op === '/grant:r' || op === '/deny'
        const kept = own.filter(e => !(e.toLowerCase().startsWith(acc.toLowerCase() + ':') && (replace || e.includes('(DENY)') === (op === '/deny'))))
        own.length = 0
        own.push(...kept, entry)
        continue
      }
      ctx.err(`Недопустимый параметр: "${ops[i - 1]}"`)
      return 87
    }
    sys.acl[key] = own
    if (!own.length) delete sys.acl[key]
    ctx.out(`обработанный файл: ${path}`)
    summary(1, 0)
    return 0
  }
}

// ---------- robocopy ----------

const robocopy: CommandDef = {
  names: ['robocopy'],
  summary: 'Надежное копирование и синхронизация папок.',
  usage: [
    'Копирование папок с отчетом, повтором и синхронизацией.',
    '',
    'ROBOCOPY источник назначение [файлы] [ключи]',
    '',
    '  /S      С подпапками, кроме пустых.',
    '  /E      С подпапками, включая пустые.',
    '  /MIR    Зеркало: как /E, но лишнее в назначении удаляется.',
    '  /MOV    Переместить файлы (удалить из источника).',
    '  /MOVE   Переместить файлы и папки.',
    '  /XF шаблон  Пропустить файлы, например /XF *.tmp',
    '  /XD папка   Пропустить папки.',
    '  /L      Только показать, что было бы сделано.',
    '  /NJH /NJS  Без заголовка и итогов.',
    '',
    'Коды выхода: 0 нечего копировать, 1 файлы скопированы, 2 есть лишние файлы, 8 и больше ошибка.',
    'Одинаковые файлы robocopy пропускает, поэтому повторный запуск быстрый.'
  ].join('\n'),
  run(ctx) {
    const sh = ctx.shell
    const fs = sh.fs
    const pos: string[] = []
    const flags = new Set<string>()
    const xf: string[] = []
    const xd: string[] = []
    let mode: 'pos' | 'xf' | 'xd' = 'pos'
    for (const a of ctx.args) {
      if (a.startsWith('/')) {
        const f = a.toLowerCase()
        if (f === '/xf') { mode = 'xf'; continue }
        if (f === '/xd') { mode = 'xd'; continue }
        mode = 'pos'
        flags.add(f.replace(/:.*/, ''))
        continue
      }
      if (mode === 'xf') xf.push(a)
      else if (mode === 'xd') xd.push(a)
      else pos.push(a)
    }
    if (pos.length < 2) { ctx.out(robocopy.usage); return 16 }
    const src = sh.resolve(pos[0])
    const dst = sh.resolve(pos[1])
    const masks = (pos.length > 2 ? pos.slice(2) : ['*.*']).map(wildcardToRegExp)
    const xfRe = xf.map(wildcardToRegExp)
    const xdRe = xd.map(x => wildcardToRegExp(x.replace(/^.*\\/, '')))
    const header = !flags.has('/njh')
    const footer = !flags.has('/njs')
    if (header) {
      ctx.out('')
      ctx.out('-------------------------------------------------------------------------------')
      ctx.out('   ROBOCOPY     ::     Robust File Copy for Windows')
      ctx.out('-------------------------------------------------------------------------------')
      ctx.out('')
      ctx.out(`   Источник : ${src}\\`)
      ctx.out(`  Назначение : ${dst}\\`)
      ctx.out('')
      ctx.out(`      Файлы : ${pos.length > 2 ? pos.slice(2).join(' ') : '*.*'}`)
      ctx.out(` Параметры : ${[...flags].map(f => f.toUpperCase()).join(' ')} /R:1000000 /W:30`)
      ctx.out('')
      ctx.out('------------------------------------------------------------------------------')
      ctx.out('')
    }
    if (!fs.isDir(src)) {
      ctx.err(`${formatDate(new Date())} ОШИБКА 2 (0x00000002) Доступ к исходной папке ${src}\\`)
      ctx.err('Не удается найти указанный файл.')
      return 16
    }
    const listOnly = flags.has('/l')
    const mir = flags.has('/mir') || flags.has('/purge')
    const deep = flags.has('/s') || flags.has('/e') || mir || flags.has('/move')
    const keepEmpty = flags.has('/e') || mir || flags.has('/move')
    const moveFiles = flags.has('/mov') || flags.has('/move')
    const st = { dirs: 0, dirsCopied: 0, files: 0, copied: 0, skipped: 0, extras: 0 }
    const hasFiles = (dir: string): boolean => fs.list(dir, true).some(n => n.type === 'file' ? masks.some(r => r.test(n.name)) : hasFiles(join(dir, n.name)))
    const walk = (s: string, d: string) => {
      st.dirs++
      const nodes = fs.list(s, true)
      const files = nodes.filter(n => n.type === 'file' && masks.some(r => r.test(n.name)) && !xfRe.some(r => r.test(n.name))) as Extract<FsNode, { type: 'file' }>[]
      if (!fs.isDir(d)) { st.dirsCopied++; if (!listOnly) fs.mkdir(d) }
      ctx.out(`${String(files.length).padStart(20)}    ${s}\\`)
      for (const f of files) {
        st.files++
        const target = fs.get(join(d, f.name))
        if (target?.type === 'file' && target.content === f.content) { st.skipped++; continue }
        st.copied++
        ctx.out(`        ${target ? 'Новее     ' : 'Новый файл'}  ${String(groupDigits(fs.size(f))).padStart(12)}    ${f.name}`)
        if (!listOnly) {
          fs.writeFile(join(d, f.name), f.content)
          if (moveFiles) fs.remove(join(s, f.name))
        }
      }
      if (mir && fs.isDir(d)) {
        for (const n of fs.list(d, true)) {
          const twin = fs.get(join(s, n.name))
          const extra = !twin || twin.type !== n.type || (n.type === 'file' && !masks.some(r => r.test(n.name)))
          if (!extra) continue
          st.extras++
          ctx.out(`        *EXTRA ${n.type === 'dir' ? 'папка' : 'файл '}           ${n.name}`)
          if (!listOnly) fs.remove(join(d, n.name), true)
        }
      }
      if (!deep) return
      for (const n of nodes) {
        if (n.type !== 'dir' || xdRe.some(r => r.test(n.name))) continue
        const sub = join(s, n.name)
        if (!keepEmpty && !hasFiles(sub)) continue
        walk(sub, join(d, n.name))
        if (flags.has('/move') && !listOnly && fs.isDir(sub) && !fs.list(sub, true).length) fs.remove(sub)
      }
    }
    walk(src, dst)
    if (footer) {
      ctx.out('')
      ctx.out('------------------------------------------------------------------------------')
      ctx.out('')
      ctx.out('                  Всего   Скопировано  Пропущено  Несоответствие   СБОЙ  Дополнительно')
      ctx.out(`   Каталогов: ${String(st.dirs).padStart(9)} ${String(st.dirsCopied).padStart(13)} ${String(st.dirs - st.dirsCopied).padStart(10)} ${'0'.padStart(15)} ${'0'.padStart(6)} ${String(mir ? st.extras : 0).padStart(14)}`)
      ctx.out(`      Файлов: ${String(st.files).padStart(9)} ${String(st.copied).padStart(13)} ${String(st.skipped).padStart(10)} ${'0'.padStart(15)} ${'0'.padStart(6)} ${String(st.extras).padStart(14)}`)
      ctx.out('')
    }
    return (st.copied ? 1 : 0) | (st.extras ? 2 : 0)
  }
}

// ---------- diskpart ----------

interface DpState { disk: number | null; formatted: boolean }

function diskpartLine(sh: Shell, line: string, st: DpState, out: (t: string) => void, err: (t: string) => void): 'exit' | void {
  const sys = sh.sys
  const w = line.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!w.length) return
  const disk = st.disk === null ? undefined : sys.disks.find(d => d.n === st.disk)
  const needDisk = () => { err('Нет выбранного диска.'); err('Выберите диск и повторите попытку.'); return true }
  const cmd = w[0] === 'sel' ? 'select' : w[0]
  switch (cmd) {
    case 'exit':
      out('')
      out('Завершение работы DiskPart...')
      return 'exit'
    case 'help':
      out('')
      out(' LIST DISK         Список дисков.')
      out(' LIST VOLUME       Список томов (разделов с буквами).')
      out(' LIST PARTITION    Разделы выбранного диска.')
      out(' SELECT DISK n     Выбрать диск.')
      out(' DETAIL DISK       Сведения о выбранном диске.')
      out(' CLEAN             Стереть все разделы выбранного диска.')
      out(' CREATE PARTITION PRIMARY   Создать раздел.')
      out(' FORMAT FS=NTFS|FAT32|EXFAT [LABEL=метка] QUICK   Отформатировать.')
      out(' ASSIGN [LETTER=буква]      Назначить букву.')
      out(' EXIT              Выход.')
      return
    case 'list':
      if (w[1] === 'disk') {
        out('')
        out('  Диск ###  Состояние      Размер   Свободно Дин  GPT')
        out('  --------  -------------  -------  -------  ---  ---')
        for (const d of sys.disks) out(`${d.n === st.disk ? '*' : ' '} Диск ${d.n}    В сети         ${String(d.sizeGb).padStart(4)} Gбайт ${(d.partitions ? '0 байт' : d.sizeGb + ' Gбайт').padStart(9)}        ${d.n === 0 ? '*' : ''}`.trimEnd())
        return
      }
      if (w[1] === 'volume') {
        out('')
        out('  Том     ###  Имя  Метка        ФС     Тип         Размер   Состояние  Сведения')
        out('  ----------  ---  -----------  -----  ----------  -------  ---------  --------')
        sys.volumes.forEach((v, i) => out(`  Том ${i}         ${(v.letter || ' ').padEnd(3)}  ${v.label.padEnd(11)}  ${v.fs.padEnd(5)}  ${v.kind.padEnd(10)}  ${String(v.sizeGb).padStart(5)} G  ${v.fs === 'RAW' ? 'Исправен ' : 'Исправен '}  ${v.letter === 'C' ? 'Загрузоч' : ''}`.trimEnd()))
        return
      }
      if (w[1] === 'partition') {
        if (!disk && needDisk()) return
        if (!disk!.partitions) { out('В выбранном диске нет разделов для отображения.'); return }
        out('')
        out('  Раздел ###  Тип              Размер   Смещение')
        out('  -------------  ----------------  -------  -------')
        out(`  Раздел 1    Основной         ${String(disk!.sizeGb).padStart(4)} Gб  1024 Кб`)
        return
      }
      break
    case 'select':
      if (w[1] === 'disk') {
        const n = parseInt(w[2] ?? '', 10)
        if (!sys.disks.some(d => d.n === n)) { err('Указанный диск недопустим.'); err('Убедитесь, что номер диска указан правильно (LIST DISK).'); return }
        st.disk = n
        out('')
        out(`Выбран диск ${n}.`)
        return
      }
      break
    case 'detail':
      if (!disk && needDisk()) return
      out('')
      out(disk!.model)
      out(`Тип            : ${disk!.n === 0 ? 'NVMe' : 'USB'}`)
      out(`Загрузочный диск : ${disk!.n === 0 ? 'Да' : 'Нет'}`)
      return
    case 'clean':
      if (!disk && needDisk()) return
      if (disk!.n === 0) {
        err('Ошибка службы виртуальных дисков:')
        err('Очистка не разрешена на диске, содержащем текущий загрузочный, системный том, том файла подкачки, аварийного дампа или гибернации.')
        return
      }
      for (const v of sys.volumes.filter(x => x.disk === disk!.n)) if (v.letter) delete sh.fs.drives[v.letter]
      sys.volumes = sys.volumes.filter(x => x.disk !== disk!.n)
      disk!.partitions = 0
      disk!.clean = true
      st.formatted = false
      out('')
      out('DiskPart: очистка диска выполнена успешно.')
      return
    case 'create':
      if (w[1] === 'partition' && w[2] === 'primary') {
        if (!disk && needDisk()) return
        if (disk!.partitions) { err('Недостаточно свободного места на диске для создания раздела.'); return }
        disk!.partitions = 1
        sys.volumes.push({ letter: '', label: '', fs: 'RAW', sizeGb: disk!.sizeGb, kind: disk!.n === 0 ? 'Раздел' : 'Сменный', disk: disk!.n })
        out('')
        out('DiskPart: указанный раздел успешно создан.')
        return
      }
      break
    case 'format': {
      if (!disk && needDisk()) return
      const vol = sys.volumes.find(v => v.disk === disk!.n)
      if (!vol) { err('Нет выбранного тома.'); err('Создайте раздел и повторите попытку.'); return }
      const kv: Record<string, string> = {}
      for (const x of line.trim().split(/\s+/).slice(1)) { const i = x.indexOf('='); if (i > 0) kv[x.slice(0, i).toLowerCase()] = x.slice(i + 1).replace(/^"|"$/g, '') }
      const fsName = (kv.fs ?? 'ntfs').toUpperCase()
      if (!['NTFS', 'FAT32', 'EXFAT'].includes(fsName)) { err('Указанный тип файловой системы недопустим.'); return }
      vol.fs = fsName === 'EXFAT' ? 'exFAT' : fsName
      vol.label = (kv.label ?? '').slice(0, 11)
      st.formatted = true
      if (vol.letter) {
        const old = sh.fs.drives[vol.letter]
        if (old) old.children = {}
      }
      out('')
      out('  Завершено (в процентах): 100')
      out('')
      out('Программа DiskPart успешно отформатировала том.')
      return
    }
    case 'assign': {
      if (!disk && needDisk()) return
      const vol = sys.volumes.find(v => v.disk === disk!.n)
      if (!vol) { err('Нет выбранного тома.'); return }
      const want = /letter=([a-z])/i.exec(line)?.[1]?.toUpperCase()
      const free = 'DEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(l => !sh.fs.drives[l] && !sys.volumes.some(v => v.letter === l))
      const letter = want ?? free!
      if (sh.fs.drives[letter] || sys.volumes.some(v => v.letter === letter && v !== vol)) { err('Указанное имя диска уже используется.'); return }
      if (vol.letter) delete sh.fs.drives[vol.letter]
      vol.letter = letter
      if (vol.fs !== 'RAW') sh.fs.drives[letter] = mkDir(letter + ':')
      out('')
      out('DiskPart: назначение имени диска или точки подключения выполнено успешно.')
      return
    }
  }
  err('Указанная команда недопустима.')
  err('Список команд: HELP.')
}

const diskpart: CommandDef = {
  names: ['diskpart'],
  summary: 'Управление дисками и разделами.',
  usage: [
    'Управление дисками, разделами и томами. Работает в своем режиме с приглашением DISKPART>.',
    '',
    'DISKPART           войти в режим diskpart, выход командой exit',
    'DISKPART /S файл   выполнить команды из файла',
    '',
    'Внутри: list disk, select disk 1, list volume, clean, create partition primary,',
    'format fs=ntfs label=Флешка quick, assign letter=F, exit. Справка: help.',
    '',
    'Нужны права администратора. Команда clean стирает диск целиком, проверяй номер через list disk.'
  ].join('\n'),
  run(ctx) {
    const sh = ctx.shell
    if (!sh.sys.admin) return denied(ctx, 'Отказано в доступе. DiskPart запускается только от имени администратора.')
    const st: DpState = { disk: null, formatted: false }
    const banner = () => {
      ctx.out('')
      ctx.out('Microsoft DiskPart, версия 10.0.22621.1')
      ctx.out('')
      ctx.out('(C) Корпорация Майкрософт (Microsoft Corporation).')
      ctx.out(`На компьютере: ${sh.computer}`)
    }
    const si = ctx.args.findIndex(a => a.toLowerCase() === '/s')
    if (si >= 0) {
      const f = ctx.args[si + 1]
      const abs = f ? sh.resolve(f) : ''
      if (!f || !sh.fs.isFile(abs)) { ctx.err('Указанный сценарий не найден.'); return 1 }
      banner()
      for (const l of sh.fs.readFile(abs).split(/\r?\n/)) {
        if (!l.trim() || /^rem\b/i.test(l.trim())) continue
        if (diskpartLine(sh, l, st, ctx.out, ctx.err) === 'exit') break
      }
      return 0
    }
    banner()
    const prompt = 'DISKPART> '
    const loop = (ans: string, io: { out: (t: string) => void; err: (t: string) => void }) => {
      const r = diskpartLine(sh, ans, st, io.out, io.err)
      if (r !== 'exit') sh.pending = { prompt, handler: loop }
      return 0
    }
    ctx.ask(prompt, loop)
    return 0
  }
}

export const adminCommands: CommandDef[] = [systeminfo, sfc, chkdsk, shutdown, runas, net, sc, reg, schtasks, netsh, icacls, robocopy, diskpart]
