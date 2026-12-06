import type { World, Setup } from './types'
import { ADMIN_TITLE, type Shell } from '../engine'
import { HOME, ran, ranWith, outputHas, all, isFile, fileHas, missing } from './checks'

const D = `${HOME}\\Desktop`
const DOC = `${HOME}\\Documents`
const RUN_CU = 'hkey_current_user\\software\\microsoft\\windows\\currentversion\\run'
const RUN_LM = 'hkey_local_machine\\software\\microsoft\\windows\\currentversion\\run'

const elevate = (sh: Shell) => { sh.sys.admin = true; sh.title = ADMIN_TITLE }
const asAdmin = (extra?: Setup): Setup => ({ ...extra, prepare: sh => { elevate(sh); extra?.prepare?.(sh) } })

const svc = (name: string) => (c: { shell: Shell }) => c.shell.sys.services.find(s => s.name.toLowerCase() === name.toLowerCase())
const regVal = (sh: Shell, key: string, name: string) => {
  const k = sh.sys.reg[key.toLowerCase()]
  if (!k) return undefined
  const n = Object.keys(k.values).find(x => x.toLowerCase() === name.toLowerCase())
  return n === undefined ? undefined : k.values[n]
}
const answered = (re: RegExp) => (c: { all: { name: string; argsRaw: string }[] }) => c.all.some(x => x.name === '<answer>' && re.test(x.argsRaw))

export const world7: World = {
  id: 'w7',
  title: 'Режим администратора',
  tagline: 'sc, net, reg, schtasks, netsh, icacls, robocopy, diskpart',
  glyph: '#',
  theme: 'admin',
  lessons: [
    {
      id: 'w7-l1',
      title: 'Службы',
      teaches: ['sc query', 'sc stop', 'sc start', 'sc config', 'net start', 'net stop'],
      setup: asAdmin(),
      steps: [
        {
          text: 'Весь этот мир идет в окне администратора: видно по заголовку. Здесь команды меняют саму систему, поэтому читай каждую строку перед Enter.\n\n**Службы** это программы, которые работают в фоне без окна: печать, обновления, поиск, DNS. `sc query` показывает запущенные службы, а `sc query имя` одну службу и ее состояние (RUNNING работает, STOPPED остановлена). Служба печати называется Spooler.',
          task: 'Посмотри состояние службы печати Spooler.',
          hint: 'sc query Spooler',
          check: all(ranWith('sc', /query\s+spooler/i), outputHas(/RUNNING/))
        },
        {
          text: 'У службы есть **тип запуска**: auto (вместе с Windows), demand (вручную, когда понадобится) и disabled (отключена). Его показывает `sc qc имя`.',
          task: 'Узнай тип запуска службы Spooler.',
          hint: 'sc qc Spooler',
          check: all(ranWith('sc', /qc\s+spooler/i), outputHas(/AUTO_START/))
        },
        {
          text: 'Классика ремонта: принтер не печатает, очередь зависла. Лечится перезапуском службы печати. `sc stop` останавливает, `sc start` запускает.',
          task: 'Останови службу Spooler.',
          hint: 'sc stop Spooler',
          check: c => svc('Spooler')(c)?.state === 'STOPPED'
        },
        {
          text: 'То же умеет `net stop` и `net start`, причем они принимают и понятное имя в кавычках, и ждут, пока служба реально запустится.',
          task: 'Запусти службу печати через net start.',
          hint: 'net start Spooler',
          check: c => ran('net')(c) && svc('Spooler')(c)?.state === 'RUNNING'
        },
        {
          text: 'Чтобы служба больше не запускалась, ее отключают: `sc config имя start= disabled`. Внимание: после `start=` обязателен пробел, это причуда sc.\n\nРаботающую службу сначала останавливают (`sc stop имя`), потом меняют тип запуска. Это две отдельные команды, по очереди.',
          task: 'Отключи службу Windows Search (WSearch): сначала останови, потом смени тип запуска на disabled.',
          hint: 'sc stop WSearch\nsc config WSearch start= disabled',
          check: c => svc('WSearch')(c)?.state === 'STOPPED' && svc('WSearch')(c)?.start === 'disabled',
          done: 'Отключенную службу запустить нельзя, пока не вернешь тип запуска demand или auto. Важные службы вроде DNS-клиента Windows остановить не даст.'
        }
      ]
    },
    {
      id: 'w7-l2',
      title: 'Реестр',
      teaches: ['reg query', 'reg add', 'reg delete', 'reg export'],
      setup: asAdmin(),
      steps: [
        {
          text: '**Реестр** это база настроек Windows и программ. Он устроен как дерево папок-**разделов**, в которых лежат **параметры** с именем, типом и значением.\n\nДва главных корня: `HKCU` настройки текущего пользователя и `HKLM` настройки всего компьютера.\n\nВ разделе Run лежат программы, которые запускаются при входе в Windows.',
          task: 'Посмотри автозагрузку пользователя: раздел HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run.',
          hint: 'reg query HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
          check: all(ranWith('reg', /query/i), outputHas(/OneDrive/))
        },
        {
          text: 'Ключ `/v имя` показывает один параметр. Посмотрим, прячет ли Проводник расширения файлов.',
          task: 'Выведи параметр HideFileExt из раздела HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced.',
          hint: 'reg query HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced /v HideFileExt',
          check: all(ranWith('reg', /\/v\s+HideFileExt/i), outputHas(/REG_DWORD\s+0x1/))
        },
        {
          text: 'Перед правкой реестра делают копию: `reg export раздел файл.reg`. Двойной щелчок по такому файлу вернет все как было.',
          task: 'Сохрани раздел Advanced в файл Desktop\\advanced.reg.',
          hint: 'reg export HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced Desktop\\advanced.reg',
          check: fileHas(`${D}\\advanced.reg`, /HideFileExt/)
        },
        {
          text: '`reg add раздел /v имя /t тип /d значение /f` создает или меняет параметр. `/f` значит без вопроса. Значение 0 у HideFileExt заставит Проводник показывать расширения: полезно, чтобы видеть вирусы вида фото.jpg.exe.',
          task: 'Включи показ расширений: поставь HideFileExt в 0.',
          hint: 'reg add HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced /v HideFileExt /t REG_DWORD /d 0 /f',
          check: c => regVal(c.shell, 'hkey_current_user\\software\\microsoft\\windows\\currentversion\\explorer\\advanced', 'HideFileExt')?.data === '0x0'
        },
        {
          text: 'Свои разделы создавать тоже можно. Типы: REG_SZ строка, REG_DWORD число.',
          task: 'Создай раздел HKCU\\Software\\Тренажёр с параметром Уровень типа REG_DWORD и значением 7.',
          hint: 'reg add HKCU\\Software\\Тренажёр /v Уровень /t REG_DWORD /d 7 /f',
          check: c => regVal(c.shell, 'hkey_current_user\\software\\тренажёр', 'Уровень')?.data === '0x7'
        },
        {
          text: '`reg delete раздел /f` удаляет раздел целиком, а с `/v имя` только один параметр. В HKLM без окна администратора ничего менять нельзя.',
          task: 'Удали раздел HKCU\\Software\\Тренажёр.',
          hint: 'reg delete HKCU\\Software\\Тренажёр /f',
          check: c => !c.shell.sys.reg['hkey_current_user\\software\\тренажёр'],
          done: 'Реестр мощный и не прощает ошибок: export перед правкой, и только те параметры, в которых уверен.'
        }
      ]
    },
    {
      id: 'w7-l3',
      title: 'Расписание',
      teaches: ['schtasks /create', 'schtasks /query', 'schtasks /run', 'schtasks /delete'],
      setup: asAdmin(),
      steps: [
        {
          text: '**Планировщик заданий** запускает команды по расписанию, даже когда ты о них забыл. `schtasks /query` показывает задания.',
          task: 'Посмотри список заданий.',
          hint: 'schtasks /query',
          check: all(ranWith('schtasks', /query/i), outputHas(/OneDrive/))
        },
        {
          text: 'Создание: `schtasks /create /tn имя /tr "команда" /sc расписание /st время`.\n\n/sc бывает daily (каждый день), weekly, once, onlogon (при входе), minute.',
          task: 'Создай задание Уборка: каждый день в 22:00 удалять все файлы из папки %TEMP%. Команда: del /q %TEMP%\\*',
          hint: 'schtasks /create /tn Уборка /tr "del /q %TEMP%\\*" /sc daily /st 22:00',
          check: c => { const t = c.shell.sys.tasks.find(x => x.name === 'Уборка'); return !!t && /del/i.test(t.run) && /ежедневно/.test(t.schedule) && t.time === '22:00' }
        },
        {
          text: 'Чтобы не ждать вечера, задание запускают вручную: `schtasks /run /tn имя`.\n\nСначала положим в TEMP мусор, чтобы было что убирать. Файл проще всего создать через echo: `echo x> путь\\имя_файла`. Папка TEMP подставляется переменной `%TEMP%`.',
          task: 'Создай файл %TEMP%\\мусор.tmp и запусти задание Уборка.',
          hint: 'echo x> %TEMP%\\мусор.tmp\nschtasks /run /tn Уборка',
          check: c => ranWith('schtasks', /\/run/i)(c) && missing(`${HOME}\\AppData\\Local\\Temp\\мусор.tmp`)(c)
        },
        {
          text: 'Удаление: `schtasks /delete /tn имя /f`.',
          task: 'Удали задание Уборка.',
          hint: 'schtasks /delete /tn Уборка /f',
          check: c => !c.shell.sys.tasks.some(t => t.name === 'Уборка'),
          done: 'Вирусы любят прятаться в планировщике. Если что-то запускается само, проверь schtasks /query.'
        }
      ]
    },
    {
      id: 'w7-l4',
      title: 'Брандмауэр и Wi-Fi',
      teaches: ['netsh advfirewall', 'netsh wlan'],
      setup: asAdmin(),
      steps: [
        {
          text: '`netsh` настраивает сеть. Начнем с Wi-Fi: Windows помнит пароли всех сетей, к которым ты подключался. Список этих сетей (профилей) показывает `netsh wlan show profiles`.',
          task: 'Выведи сохраненные профили Wi-Fi.',
          hint: 'netsh wlan show profiles',
          check: all(ran('netsh'), outputHas(/Kafe_Free/))
        },
        {
          text: 'Забыл пароль от домашней сети? `netsh wlan show profile name="имя" key=clear` покажет его в строке Содержимое ключа. Работает только в окне администратора.',
          task: 'Узнай пароль сети FRITZ!Box 7590 HK.',
          hint: 'netsh wlan show profile name="FRITZ!Box 7590 HK" key=clear',
          check: outputHas(/Содержимое ключа\s+:\s+7431/)
        },
        {
          text: '**Брандмауэр** решает, какие подключения пускать в компьютер. У него три профиля: для домашней сети, для рабочей и для общественной. Состояние всех сразу показывает `netsh advfirewall show allprofiles state`: ВКЛЮЧИТЬ значит включен.',
          task: 'Покажи состояние брандмауэра во всех профилях.',
          hint: 'netsh advfirewall show allprofiles state',
          check: all(ran('netsh'), outputHas(/ВКЛЮЧИТЬ/))
        },
        {
          text: 'Если брандмауэр кто-то выключил, его включают сразу во всех профилях: `netsh advfirewall set allprofiles state on` (off выключает). Слово show в команде смотрит, а set меняет.',
          task: 'Включи брандмауэр во всех профилях. Даже если он уже включен, команда ничего не сломает.',
          hint: 'netsh advfirewall set allprofiles state on',
          check: ranWith('netsh', /set\s+allprofiles\s+state\s+on/i, true)
        },
        {
          text: 'Чтобы друзья подключились к твоему игровому серверу, нужно открыть порт, а не выключать брандмауэр целиком:\n\n`netsh advfirewall firewall add rule name="Имя" dir=in action=allow protocol=TCP localport=порт`\n\ndir=in входящие, action=allow разрешить.',
          task: 'Открой входящий TCP-порт 8080 правилом с именем Веб-сервер.',
          hint: 'netsh advfirewall firewall add rule name="Веб-сервер" dir=in action=allow protocol=TCP localport=8080',
          check: c => c.shell.sys.rules.some(r => r.name === 'Веб-сервер' && r.dir === 'in' && r.action === 'allow' && r.port === '8080')
        },
        {
          text: 'Правила удаляют по имени.',
          task: 'Удали правило Веб-сервер.',
          hint: 'netsh advfirewall firewall delete rule name="Веб-сервер"',
          check: c => ran('netsh')(c) && !c.shell.sys.rules.some(r => r.name === 'Веб-сервер'),
          done: 'Открывай только нужный порт и удаляй правило, когда оно больше не нужно.'
        }
      ]
    },
    {
      id: 'w7-l5',
      title: 'Права на файлы',
      teaches: ['icacls', '/grant', '/deny', '/inheritance:r', '/reset'],
      setup: asAdmin({ cwd: DOC, files: { 'Users\\user\\Documents\\дневник.txt': 'Секреты\r\n' } }),
      steps: [
        {
          text: 'У каждого файла есть список: кто и что может с ним делать. `icacls файл` его показывает.\n\nБуквы: F полный доступ, M изменение, RX чтение и запуск, R чтение, W запись. **(I)** значит, что право унаследовано от папки выше.',
          task: 'Посмотри права на дневник.txt.',
          hint: 'icacls дневник.txt',
          check: all(ran('icacls'), outputHas(/\(I\)\(F\)/))
        },
        {
          text: '`/grant пользователь:(права)` выдает права, `/deny` запрещает. Запрет сильнее разрешения.',
          task: 'Запрети учетной записи Гость читать дневник.txt.',
          hint: 'icacls дневник.txt /deny Гость:(R)',
          check: c => (c.shell.sys.acl[`${DOC}\\дневник.txt`.toLowerCase()] ?? []).some(e => /Гость:\(DENY\)\(R\)/.test(e))
        },
        {
          text: 'Чтобы файл видел только ты, отключают наследование `/inheritance:r` (унаследованные права исчезнут) и сразу выдают себе полный доступ. Обе части пишут в одной команде, одну за другой:\n\n`icacls файл /inheritance:r /grant пользователь:(права)`\n\nПорядок важен: без своего права можно запереть файл и от себя. С папкой все точно так же, только вместо имени файла путь к папке.',
          task: 'Сделай так, чтобы на дневник.txt был только полный доступ для user: отключи наследование и выдай user:(F) одной командой.',
          hint: 'icacls дневник.txt /inheritance:r /grant user:(F)',
          check: c => {
            const k = `${DOC}\\дневник.txt`.toLowerCase()
            return c.shell.sys.noInherit.includes(k) && (c.shell.sys.acl[k] ?? []).some(e => /\\user:\(F\)/.test(e))
          }
        },
        {
          text: 'Проверь результат: (I) больше нет.',
          task: 'Снова выведи права дневника.',
          hint: 'icacls дневник.txt',
          check: all(ran('icacls'), outputHas(/user:\(F\)/), c => !c.result.lines.some(l => /\(I\)/.test(l.text)))
        },
        {
          text: '`/reset` возвращает права по умолчанию: наследование включено, свои записи удалены. Спасает, если что-то запер слишком сильно.',
          task: 'Сбрось права дневника.',
          hint: 'icacls дневник.txt /reset',
          check: c => !c.shell.sys.acl[`${DOC}\\дневник.txt`.toLowerCase()] && !c.shell.sys.noInherit.includes(`${DOC}\\дневник.txt`.toLowerCase()),
          done: 'Права на системные папки вроде C:\\Windows лучше не трогать вообще.'
        }
      ]
    },
    {
      id: 'w7-l6',
      title: 'Robocopy',
      teaches: ['robocopy', '/e', '/mir', '/xf', '/l'],
      setup: asAdmin({
        files: {
          'Users\\user\\Проект\\main.txt': 'код\r\n',
          'Users\\user\\Проект\\docs\\readme.txt': 'описание\r\n',
          'Users\\user\\Проект\\temp\\cache.tmp': 'мусор',
          'Users\\user\\Проект\\пусто\\': null
        }
      }),
      steps: [
        {
          text: '`robocopy` это copy и xcopy для взрослых: он копирует папки целиком, пропускает уже одинаковые файлы, умеет повторять при сбоях и пишет отчет.\n\nФормат: `robocopy источник назначение [ключи]`. Ключ `/e` берет все подпапки, даже пустые.',
          task: 'Скопируй папку Проект в E:\\Проект со всеми подпапками.',
          hint: 'robocopy Проект E:\\Проект /e',
          check: all(isFile('E:\\Проект\\docs\\readme.txt'), c => c.shell.fs.isDir('E:\\Проект\\пусто'))
        },
        {
          text: 'Запусти ту же команду еще раз и посмотри на итог: файлы попадут в столбец Пропущено. Robocopy копирует только то, что изменилось, поэтому повторные копии быстрые.\n\nКод выхода у robocopy особенный: 0 нечего копировать, 1 что-то скопировано. Ошибка начинается с 8.',
          task: 'Повтори копирование и выведи %ERRORLEVEL%.',
          hint: 'robocopy Проект E:\\Проект /e\necho %ERRORLEVEL%',
          check: all(ran('echo'), outputHas(/^0$/))
        },
        {
          text: '`/xf шаблон` пропускает файлы, `/xd папка` пропускает папки. Мусор в копии не нужен.',
          task: 'Скопируй Проект в Desktop\\Копия со всеми подпапками, но без файлов *.tmp.',
          hint: 'robocopy Проект Desktop\\Копия /e /xf *.tmp',
          check: all(isFile(`${D}\\Копия\\main.txt`), missing(`${D}\\Копия\\temp\\cache.tmp`))
        },
        {
          text: '`/mir` делает **зеркало**: назначение становится точной копией источника, а лишнее в нем удаляется. Это удобно для бэкапа и опасно при ошибке в путях. Поэтому сначала запускают с `/l`: robocopy только покажет, что сделал бы.',
          task: 'Удали Проект\\main.txt и посмотри с /l, что сделает зеркалирование в E:\\Проект.',
          hint: 'del Проект\\main.txt\nrobocopy Проект E:\\Проект /mir /l',
          check: all(ranWith('robocopy', /\/l/i, false), outputHas(/\*EXTRA/), isFile('E:\\Проект\\main.txt'))
        },
        {
          text: 'Список изменений понятен: в копии удалится main.txt. Теперь по-настоящему.',
          task: 'Выполни зеркалирование Проект в E:\\Проект.',
          hint: 'robocopy Проект E:\\Проект /mir',
          check: all(ranWith('robocopy', /\/mir/i, false), missing('E:\\Проект\\main.txt')),
          done: 'robocopy /mir плюс schtasks дают автоматический бэкап. Это будет в испытании.'
        }
      ]
    },
    {
      id: 'w7-l7',
      title: 'Диски',
      teaches: ['diskpart', 'list disk', 'select disk', 'clean', 'format', 'assign'],
      setup: asAdmin(),
      steps: [
        {
          text: '`diskpart` управляет дисками и разделами. Он работает в своем режиме: после запуска приглашение меняется на `DISKPART>`, и ты пишешь его команды, пока не наберешь `exit`.\n\nСамое главное в diskpart: **сначала посмотри, потом выбери, потом действуй**.\n\nСмотрят командой `list disk`: она выводит все диски с номерами и размерами. Набери сначала `diskpart`, а когда приглашение сменится на DISKPART>, набери `list disk`.',
          task: 'Запусти diskpart и выведи список дисков.',
          hint: 'diskpart\nlist disk',
          check: answered(/^list\s+disk$/i)
        },
        {
          text: 'Диск 0 это системный, на нем Windows. Диск 1 размером 14 ГБ это флешка. Номер проверяют по размеру, иначе можно стереть не тот диск.\n\nВыбирают диск командой `select disk номер`. Все следующие команды diskpart будут относиться к выбранному диску.',
          task: 'Выбери флешку.',
          hint: 'select disk 1',
          check: answered(/^sel(ect)?\s+disk\s+1$/i)
        },
        {
          text: '`clean` стирает с выбранного диска все разделы. Флешка исчезнет из системы до конца настройки. Это лечит флешки, которые Windows не может отформатировать обычным способом.',
          task: 'Очисти флешку.',
          hint: 'clean',
          check: c => !!c.shell.sys.disks.find(d => d.n === 1)?.clean
        },
        {
          text: 'Теперь две команды по очереди. Сначала раздел на весь диск: `create partition primary`. Потом форматирование: `format fs=система label=метка quick`.\n\n`fs` это файловая система: ntfs для дисков и больших файлов, fat32 для флешек, которые должны читаться везде, даже в старых телевизорах. `label` метка тома, `quick` быстрое форматирование.',
          task: 'Создай основной раздел и отформатируй его в NTFS с меткой USB.',
          hint: 'create partition primary\nformat fs=ntfs label=USB quick',
          check: c => c.shell.sys.volumes.some(v => v.disk === 1 && v.fs === 'NTFS' && v.label === 'USB')
        },
        {
          text: 'Осталось дать тому букву, иначе его не будет видно в Проводнике: `assign letter=буква`. Потом выйди из diskpart командой `exit`, и приглашение снова станет обычным.',
          task: 'Назначь букву F и выйди.',
          hint: 'assign letter=F\nexit',
          check: c => c.shell.fs.hasDrive('F') && !c.shell.pending,
          done: 'Флешка снова в строю под буквой F. Мир администратора пройден, впереди испытание.'
        }
      ]
    }
  ],
  missions: [
    {
      id: 'w7-m1',
      title: 'Автозагрузка-паразит',
      story: 'При каждом входе в Windows вылезает реклама. Найди в автозагрузке реестра (HKCU и HKLM, раздел Software\\Microsoft\\Windows\\CurrentVersion\\Run) две записи, которые ведут в C:\\Users\\Public, и удали их. OneDrive и SecurityHealth не трогай.',
      setup: asAdmin({
        prepare: sh => {
          sh.sys.reg[RUN_CU].values.CoolBar = { type: 'REG_SZ', data: 'C:\\Users\\Public\\coolbar.exe /silent' }
          sh.sys.reg[RUN_LM].values.Updater = { type: 'REG_SZ', data: 'C:\\Users\\Public\\updater.exe' }
        }
      }),
      check: c => {
        const cu = c.shell.sys.reg[RUN_CU]?.values ?? {}
        const lm = c.shell.sys.reg[RUN_LM]?.values ?? {}
        return !cu.CoolBar && !lm.Updater && !!cu.OneDrive && !!lm.SecurityHealth
      },
      hints: ['reg query по обоим разделам Run покажет, кто там лишний.', 'reg delete раздел /v имя /f удаляет один параметр.', 'reg delete HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run /v CoolBar /f\nreg delete HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Run /v Updater /f'],
      par: 4,
      solution: 'reg delete HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run /v CoolBar /f\nreg delete HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Run /v Updater /f'
    },
    {
      id: 'w7-m2',
      title: 'Служба-шпион',
      story: 'Среди служб завелась FastUpdate, которая запускается вместе с Windows из папки C:\\Users\\Public. Останови ее и сделай так, чтобы она больше никогда не запустилась сама.',
      setup: asAdmin({ prepare: sh => { sh.sys.services.push({ name: 'FastUpdate', display: 'Fast Update Helper', state: 'RUNNING', start: 'auto', path: 'C:\\Users\\Public\\fu.exe' }) } }),
      check: c => svc('FastUpdate')(c)?.state === 'STOPPED' && svc('FastUpdate')(c)?.start === 'disabled',
      hints: ['Две команды sc: остановить и поменять тип запуска.', 'После start= обязателен пробел.', 'sc stop FastUpdate\nsc config FastUpdate start= disabled'],
      par: 2,
      solution: 'sc stop FastUpdate\nsc config FastUpdate start= disabled'
    },
    {
      id: 'w7-m3',
      title: 'Бэкап, который делает себя сам',
      story: 'Создай задание Бэкап: каждый день в 21:00 папка Documents зеркалится на флешку в E:\\Backup через robocopy. Запусти задание один раз прямо сейчас, чтобы убедиться, что копия появилась.',
      setup: asAdmin(),
      check: c => {
        const t = c.shell.sys.tasks.find(x => x.name.toLowerCase() === 'бэкап')
        return !!t && /ежедневно/.test(t.schedule) && t.time === '21:00' && /robocopy/i.test(t.run) && /\/mir/i.test(t.run) && isFile('E:\\Backup\\notes.txt')(c)
      },
      hints: ['schtasks /create с /tn, /tr, /sc и /st, а затем /run.', 'Команду для /tr целиком возьми в кавычки: "robocopy C:\\Users\\user\\Documents E:\\Backup /mir".', 'schtasks /create /tn Бэкап /tr "robocopy C:\\Users\\user\\Documents E:\\Backup /mir" /sc daily /st 21:00\nschtasks /run /tn Бэкап'],
      par: 2,
      solution: 'schtasks /create /tn Бэкап /tr "robocopy C:\\Users\\user\\Documents E:\\Backup /mir" /sc daily /st 21:00\nschtasks /run /tn Бэкап'
    },
    {
      id: 'w7-m4',
      title: 'Сервер для друзей',
      story: 'Ты поднял сервер Minecraft на порту 25565, а друг посоветовал просто выключить брандмауэр, и ты его послушал. Верни защиту и открой только нужный входящий TCP-порт.',
      setup: asAdmin({ prepare: sh => { sh.sys.firewall = false } }),
      check: c => c.shell.sys.firewall && c.shell.sys.rules.some(r => r.dir === 'in' && r.action === 'allow' && r.port === '25565' && /tcp/i.test(r.protocol)),
      hints: ['Брандмауэр включается через netsh advfirewall set allprofiles.', 'Потом правило add rule с dir=in, action=allow, protocol=TCP и localport=25565.', 'netsh advfirewall set allprofiles state on\nnetsh advfirewall firewall add rule name="Minecraft" dir=in action=allow protocol=TCP localport=25565'],
      par: 2,
      solution: 'netsh advfirewall set allprofiles state on\nnetsh advfirewall firewall add rule name="Minecraft" dir=in action=allow protocol=TCP localport=25565'
    },
    {
      id: 'w7-m5',
      title: 'Личная папка',
      story: 'В Documents есть папка Личное. Сделай так, чтобы права на нее были только у тебя (user) с полным доступом, а унаследованных записей не осталось.',
      setup: asAdmin({ files: { 'Users\\user\\Documents\\Личное\\письмо.txt': 'Привет\r\n' } }),
      check: c => {
        const k = `${DOC}\\Личное`.toLowerCase()
        const own = c.shell.sys.acl[k] ?? []
        return c.shell.sys.noInherit.includes(k) && own.length === 1 && /\\user:.*F/.test(own[0])
      },
      hints: ['Нужны два действия в icacls: убрать наследование и выдать себе права.', 'Их можно сделать одной командой: /inheritance:r и /grant.', 'icacls Documents\\Личное /inheritance:r /grant user:(F)'],
      par: 1,
      solution: 'icacls Documents\\Личное /inheritance:r /grant user:(F)'
    },
    {
      id: 'w7-m6',
      title: 'Флешка-призрак',
      story: 'Флешку вставили, а в Проводнике ее нет: диск E: пропал. В diskpart видно, что на флешке раздел без файловой системы (RAW). Верни флешку под буквой E: в файловой системе FAT32 с меткой FLASH. Системный диск не трогай.',
      setup: asAdmin({
        prepare: sh => {
          delete sh.fs.drives.E
          const v = sh.sys.volumes.find(x => x.disk === 1)!
          v.letter = ''
          v.fs = 'RAW'
          v.label = ''
        }
      }),
      check: c => c.shell.fs.hasDrive('E') && c.shell.fs.hasDrive('C') && c.shell.sys.volumes.some(v => v.disk === 1 && v.letter === 'E' && v.fs === 'FAT32' && v.label === 'FLASH'),
      hints: ['Все делается в diskpart: выбрать диск 1, отформатировать и назначить букву.', 'format fs=fat32 label=FLASH quick, потом assign letter=E. Для надежности можно начать с clean и create partition primary.', 'diskpart\nselect disk 1\nformat fs=fat32 label=FLASH quick\nassign letter=E\nexit'],
      par: 5,
      solution: 'diskpart\nselect disk 1\nformat fs=fat32 label=FLASH quick\nassign letter=E\nexit'
    },
    {
      id: 'w7-m7',
      title: 'Защита от дурака',
      story: 'Напиши на рабочем столе admin.bat. Если его запустили без прав администратора, он пишет Запусти от имени администратора и больше ничего. Если права есть, пишет Права есть. Проверка тихая: никаких системных ошибок на экране.',
      setup: { cwd: D },
      check: c => {
        if (!isFile(`${D}\\admin.bat`)(c) || !c.all.some(x => x.kind === 'batch')) return false
        const run = (admin: boolean) => {
          const sh = c.shell.clone()
          sh.sys.admin = admin
          const r = sh.run('admin')
          return r.lines.map(l => l.text).join('\n')
        }
        const no = run(false)
        const yes = run(true)
        return /Запусти от имени администратора/i.test(no) && !/Права есть/i.test(no) && !/ошибка/i.test(no) && /Права есть/i.test(yes) && !/Запусти от/i.test(yes)
      },
      hints: ['Права проверяет net session, а результат виден по ERRORLEVEL.', 'Вывод и ошибки net session спрячь: >nul 2>&1. Затем if errorlevel 1 (...) else (...). При записи через echo экранируй спецсимволы знаком ^.', 'echo @echo off> admin.bat\necho net session ^>nul 2^>^&1 >> admin.bat\necho if errorlevel 1 (echo Запусти от имени администратора) else (echo Права есть)>> admin.bat\nadmin'],
      par: 4,
      solution: 'echo @echo off> admin.bat\necho net session ^>nul 2^>^&1 >> admin.bat\necho if errorlevel 1 (echo Запусти от имени администратора) else (echo Права есть)>> admin.bat\nadmin'
    }
  ]
}
