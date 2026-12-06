import type { World } from './types'
import { ADMIN_TITLE } from '../engine'
import { HOME, ran, ranWith, outputHas, all } from './checks'

const D = `${HOME}\\Desktop`

const hung = (name: string, pid: number, memKb = 310_000) => ({ pid, name, memKb, session: 'Console' as const, hung: true })

export const world6: World = {
  id: 'w6',
  title: 'Система и процессы',
  tagline: 'systeminfo, tasklist /fi, taskkill /f, shutdown, runas, sfc, chkdsk',
  glyph: 'PID',
  theme: 'terminal',
  lessons: [
    {
      id: 'w6-l1',
      title: 'Паспорт компьютера',
      teaches: ['systeminfo', 'hostname', 'findstr /c:'],
      steps: [
        {
          text: '`systeminfo` выводит все о компьютере: версию Windows, дату установки, процессор, объем памяти, время последней загрузки и установленные обновления.',
          task: 'Выведи сведения о системе.',
          hint: 'systeminfo',
          check: all(ran('systeminfo'), outputHas(/Название ОС/))
        },
        {
          text: 'Вывод длинный, поэтому его фильтруют через конвейер, как в мире 3: `команда | find "текст"`. find ищет и кусок слова, поэтому одним куском можно поймать сразу несколько похожих строк. Про память в выводе systeminfo две строки: Полный объем физической памяти и Доступная физическая память. Подумай, какой кусок есть в обеих.',
          task: 'Выведи только строки про физическую память: сколько ее всего и сколько свободно.',
          hint: 'systeminfo | find "физическ"',
          check: all(ran('systeminfo'), outputHas(/физической памяти/), outputHas(/Доступная/), c => !c.result.lines.some(l => /Название ОС/.test(l.text)))
        },
        {
          text: 'find умеет искать только одно. Если нужны строки с разными фразами, берут `findstr`: каждая фраза пишется после `/c:` в кавычках, и таких фраз можно указать несколько.\n\n`команда | findstr /c:"фраза 1" /c:"фраза 2"`\n\nВремя загрузки полезно знать: если компьютер не перезагружали месяц, многие проблемы лечатся перезагрузкой.',
          task: 'Выведи название ОС и время загрузки системы одной строкой команд.',
          hint: 'systeminfo | findstr /c:"Название ОС" /c:"Время загрузки"',
          check: all(ran('findstr'), outputHas(/Название ОС/), outputHas(/Время загрузки/))
        },
        {
          text: 'Имя компьютера в сети выдает `hostname`. Оно же есть в переменной `%COMPUTERNAME%`.',
          task: 'Узнай имя компьютера.',
          hint: 'hostname',
          check: all(ran('hostname'), outputHas(/DESKTOP-CMD/)),
          done: 'Теперь ты можешь быстро ответить мастеру, что у тебя за компьютер.'
        }
      ]
    },
    {
      id: 'w6-l2',
      title: 'Процессы под лупой',
      teaches: ['tasklist /fi', 'find /c'],
      steps: [
        {
          text: 'Любая запущенная программа это **процесс** с номером PID. `tasklist` показывает их все вместе с занятой памятью.',
          task: 'Выведи список процессов.',
          hint: 'tasklist',
          check: all(ran('tasklist'), outputHas(/explorer\.exe/))
        },
        {
          text: 'У tasklist есть свои фильтры `/fi`. Фильтр по имени: `/fi "imagename eq notepad.exe"`. eq значит равно.',
          task: 'Покажи только процессы chrome.exe через фильтр /fi.',
          hint: 'tasklist /fi "imagename eq chrome.exe"',
          check: all(ranWith('tasklist', /\/fi/i), outputHas(/chrome\.exe/), c => !c.result.lines.some(l => /explorer/.test(l.text)))
        },
        {
          text: 'Фильтр по памяти ищет прожорливые программы: `/fi "memusage gt 100000"`. gt больше, lt меньше, число в килобайтах (100 000 КБ это около 100 МБ).',
          task: 'Найди процессы, которые занимают больше 90 000 КБ.',
          hint: 'tasklist /fi "memusage gt 90000"',
          check: all(ranWith('tasklist', /memusage/i), outputHas(/explorer\.exe/), c => !c.result.lines.some(l => /notepad/.test(l.text)))
        },
        {
          text: '`find /c` считает строки. С конвейером получается счетчик: сколько вкладок-процессов у браузера.',
          task: 'Посчитай, сколько процессов chrome.exe запущено.',
          hint: 'tasklist | find /c "chrome"',
          check: all(ranWith('find', /\/c/i), outputHas(/^2$/)),
          done: 'Каждая вкладка браузера часто отдельный процесс. Вот куда уходит память.'
        }
      ]
    },
    {
      id: 'w6-l3',
      title: 'Зависшая программа',
      teaches: ['taskkill /f', 'taskkill /pid', 'status eq not responding'],
      setup: { prepare: sh => { sh.processes.push(hung('game.exe', 7340, 1_420_000), hung('player.exe', 7412), hung('editor.exe', 7520)) } },
      steps: [
        {
          text: 'Зависшая программа не отвечает на просьбы закрыться. В tasklist их ищут фильтром `/fi "status eq not responding"`.',
          task: 'Найди зависшие программы.',
          hint: 'tasklist /fi "status eq not responding"',
          check: all(ranWith('tasklist', /not responding/i), outputHas(/game\.exe/))
        },
        {
          text: 'Обычный `taskkill /im` вежливо просит программу закрыться. Попробуй.',
          task: 'Попробуй закрыть game.exe без ключа /f.',
          hint: 'taskkill /im game.exe',
          check: c => c.last.some(x => x.name === 'taskkill') && c.result.lines.some(l => /не отвечает/.test(l.text)),
          done: 'Зависшая программа просьбу не услышала.'
        },
        {
          text: 'Ключ `/f` завершает процесс принудительно, как кнопка Снять задачу в диспетчере. Несохраненные данные в программе пропадут.',
          task: 'Закрой game.exe принудительно.',
          hint: 'taskkill /f /im game.exe',
          check: c => !c.shell.processes.some(p => p.name === 'game.exe')
        },
        {
          text: 'По PID можно закрыть один конкретный процесс, когда с одинаковым именем их несколько.',
          task: 'Закрой процесс chrome.exe с PID 3368, второй оставь.',
          hint: 'taskkill /pid 3368',
          check: c => !c.shell.processes.some(p => p.pid === 3368) && c.shell.processes.some(p => p.pid === 3312),
          done: 'Ты закрыл одну вкладку, а браузер продолжил работать.'
        },
        {
          text: 'Зависших программ было несколько: кроме game.exe висят еще две. Писать имя каждой долго. taskkill понимает те же фильтры, что и tasklist:\n\n`taskkill /f /fi "фильтр"`\n\nВместо имени процесса подставляешь фильтр, и taskkill закроет все, что под него подходит.',
          task: 'Закрой все оставшиеся зависшие программы одной командой.',
          hint: 'taskkill /f /fi "status eq not responding"',
          check: c => c.last.some(x => x.name === 'taskkill') && !c.shell.processes.some(p => p.hung) && c.shell.processes.some(p => p.pid === 3312)
        }
      ]
    },
    {
      id: 'w6-l4',
      title: 'Выключение по таймеру',
      teaches: ['shutdown /s', 'shutdown /r', 'shutdown /a', '/t', '/c'],
      steps: [
        {
          text: '`shutdown /s` выключает компьютер, `/r` перезагружает. `/t` задает задержку в секундах. Например, засыпаешь под фильм: `shutdown /s /t 1800` выключит компьютер через полчаса.\n\nВ тренажёре компьютер, конечно, не выключится.',
          task: 'Запланируй выключение через час.',
          hint: 'shutdown /s /t 3600',
          check: c => /выключение через 3600/.test(c.shell.sys.shutdown ?? '')
        },
        {
          text: 'Передумал? `shutdown /a` отменяет запланированное выключение. Эту команду полезно помнить наизусть.',
          task: 'Отмени выключение.',
          hint: 'shutdown /a',
          check: c => ranWith('shutdown', /\/a/i)(c) && c.shell.sys.shutdown === null
        },
        {
          text: '`/c "текст"` показывает пользователю сообщение. Так администраторы предупреждают о перезагрузке.',
          task: 'Запланируй перезагрузку через 5 минут с сообщением Сохраните работу.',
          hint: 'shutdown /r /t 300 /c "Сохраните работу"',
          check: c => /перезагрузка через 300/.test(c.shell.sys.shutdown ?? '') && /\/c/i.test(c.line)
        },
        {
          text: 'Второе выключение поверх первого запланировать нельзя: Windows ответит ошибкой 1190. Сначала отмена, потом новый план.',
          task: 'Отмени перезагрузку.',
          hint: 'shutdown /a',
          check: c => c.shell.sys.shutdown === null && ranWith('shutdown', /\/a/i)(c),
          done: 'Еще есть /l выход из системы и /h гибернация.'
        }
      ]
    },
    {
      id: 'w6-l5',
      title: 'Права администратора',
      teaches: ['runas', 'whoami /groups', 'net session'],
      steps: [
        {
          text: 'Даже если твоя учетная запись входит в группу Администраторы, обычное окно cmd работает с **ограниченными правами**. Это защита: случайная команда или вирус не смогут сломать систему.\n\n`whoami /groups` показывает уровень окна. Смотри последнюю строку.',
          task: 'Посмотри свои группы и уровень окна.',
          hint: 'whoami /groups',
          check: all(ranWith('whoami', /groups/i), outputHas(/Средний/))
        },
        {
          text: 'Средний уровень значит обычные права. Попробуем команду, которой нужно больше.',
          task: 'Запусти проверку системных файлов sfc /scannow.',
          hint: 'sfc /scannow',
          check: c => c.last.some(x => x.name === 'sfc') && c.result.lines.some(l => /права администратора/.test(l.text)),
          done: 'Отказ. Без прав администратора sfc не работает.'
        },
        {
          text: 'В Windows окно администратора открывают так: Пуск, набрать cmd, правой кнопкой по Командной строке, **Запуск от имени администратора**. Заголовок окна начнется со слова Администратор.\n\nИз консоли то же делает `runas /user:имя_пользователя программа`: учетная запись администратора называется Администратор, а программа нам нужна cmd. После Enter он спросит пароль: впиши его в то же поле ввода и снова нажми Enter. В тренажёре подойдет любой непустой, например 12345.',
          task: 'Открой окно администратора через runas.',
          hint: 'runas /user:Администратор cmd\n12345',
          check: c => c.shell.sys.admin && c.shell.title === ADMIN_TITLE
        },
        {
          text: 'Проверим уровень еще раз.',
          task: 'Снова выведи группы.',
          hint: 'whoami /groups',
          check: all(ranWith('whoami', /groups/i), outputHas(/Высокий/))
        },
        {
          text: 'В скриптах права проверяют хитро: `net session` без прав администратора дает ошибку, а с правами работает. По коду возврата скрипт понимает, в каком он окне.\n\nСам вывод при этом не нужен, его прячут: `команда >nul 2>&1`. `>nul` выбрасывает обычный вывод, а `2>&1` отправляет ошибки туда же, куда обычный вывод, то есть тоже в nul. Код возврата лежит в переменной ERRORLEVEL (мир 4): 0 значит права есть.',
          task: 'Выполни net session без вывода на экран, а потом выведи код возврата.',
          hint: 'net session >nul 2>&1\necho %ERRORLEVEL%',
          check: c => c.all.some(x => x.name === 'net' && x.code === 0) && c.last.some(x => x.name === 'echo') && c.result.lines.some(l => l.text.trim() === '0'),
          done: 'Работай в окне администратора только когда это нужно, и внимательно читай команды перед Enter.'
        }
      ]
    },
    {
      id: 'w6-l6',
      title: 'Ремонт системы',
      teaches: ['sfc /scannow', 'chkdsk', 'chkdsk /f'],
      setup: {
        prepare: sh => {
          sh.sys.admin = true
          sh.title = ADMIN_TITLE
          sh.sys.corrupt = ['C:\\Windows\\System32\\calc.exe']
          sh.fs.writeFile('C:\\Windows\\System32\\calc.exe', '??')
          sh.sys.badSectors = true
        }
      },
      steps: [
        {
          text: 'Это окно уже открыто от имени администратора, видно по заголовку.\n\n`sfc /verifyonly` проверяет системные файлы Windows, ничего не исправляя.',
          task: 'Проверь системные файлы без исправления.',
          hint: 'sfc /verifyonly',
          check: all(ranWith('sfc', /verifyonly/i, false), outputHas(/нарушения целостности/))
        },
        {
          text: 'Нарушения найдены. `sfc /scannow` проверит и заменит поврежденные файлы правильными копиями. В настоящей Windows это занимает 10-20 минут.',
          task: 'Восстанови системные файлы.',
          hint: 'sfc /scannow',
          check: c => ranWith('sfc', /scannow/i)(c) && !c.shell.sys.corrupt.length
        },
        {
          text: '`chkdsk` проверяет диск на ошибки файловой системы. Буква диска пишется первой: `chkdsk D:`. В тренажёре флешка это диск E:.',
          task: 'Проверь флешку E:.',
          hint: 'chkdsk E:',
          check: all(ranWith('chkdsk', /e:/i, false), outputHas(/параметром \/F/))
        },
        {
          text: 'Ключ `/f` исправляет найденные ошибки. Флешку chkdsk чинит сразу.',
          task: 'Исправь ошибки на флешке.',
          hint: 'chkdsk E: /f',
          check: c => ranWith('chkdsk', /\/f/i)(c) && !c.shell.sys.badSectors
        },
        {
          text: 'А системный диск C: занят самой Windows, поэтому с ключом /f для него chkdsk предложит проверку при следующей перезагрузке. На вопрос отвечают Y: впиши его в то же поле ввода и нажми Enter.',
          task: 'Запланируй проверку диска C: и согласись.',
          hint: 'chkdsk C: /f\nY',
          check: c => c.shell.sys.chkdskPending,
          done: 'sfc лечит файлы Windows, chkdsk лечит сам диск. Мир пройден, впереди испытание.'
        }
      ]
    }
  ],
  missions: [
    {
      id: 'w6-m1',
      title: 'Пожиратель памяти',
      story: 'Компьютер еле ползет. Кто-то съел почти всю память. Найди процесс, который занимает больше 1 000 000 КБ, и закрой его. Остальные программы не трогай.',
      setup: { prepare: sh => { sh.processes.push({ pid: 8120, name: 'updater_helper.exe', memKb: 2_350_000, session: 'Console' }) } },
      check: c => !c.shell.processes.some(p => p.pid === 8120) && c.shell.processes.filter(p => p.name === 'chrome.exe').length === 2 && c.shell.processes.some(p => p.name === 'notepad.exe'),
      hints: ['tasklist умеет фильтровать по памяти.', 'Фильтр "memusage gt 1000000" покажет виновника, затем taskkill /im.', 'tasklist /fi "memusage gt 1000000"\ntaskkill /im updater_helper.exe'],
      par: 2,
      solution: 'tasklist /fi "memusage gt 1000000"\ntaskkill /im updater_helper.exe'
    },
    {
      id: 'w6-m2',
      title: 'Ледниковый период',
      story: 'Зависли сразу несколько программ, и сколько их, никто не знает. Закрой все зависшие процессы. Работающие должны остаться.',
      setup: { prepare: sh => { sh.processes.push(hung('photoshop.exe', 7001), hung('player.exe', 7002), hung('game.exe', 7003)) } },
      check: c => !c.shell.processes.some(p => p.hung) && c.shell.processes.some(p => p.name === 'explorer.exe') && c.shell.processes.some(p => p.name === 'notepad.exe'),
      hints: ['Зависшие ищет фильтр "status eq not responding".', 'Тот же фильтр /fi понимает и taskkill. Не забудь /f.', 'taskkill /f /fi "status eq not responding"'],
      par: 1,
      solution: 'taskkill /f /fi "status eq not responding"'
    },
    {
      id: 'w6-m3',
      title: 'Ночная перезагрузка',
      story: 'Обновления требуют перезагрузки, но сейчас идет работа. Запланируй перезагрузку ровно через 2 часа с сообщением для пользователя.',
      check: c => /перезагрузка через 7200 с/.test(c.shell.sys.shutdown ?? '') && c.all.some(x => x.name === 'shutdown' && /\/c/i.test(x.argsRaw)),
      hints: ['Перезагрузка это /r, задержка в секундах /t.', 'В двух часах 7200 секунд, сообщение задает /c "текст".', 'shutdown /r /t 7200 /c "Перезагрузка для обновлений"'],
      par: 1,
      solution: 'shutdown /r /t 7200 /c "Перезагрузка для обновлений"'
    },
    {
      id: 'w6-m4',
      title: 'Анкета для мастера',
      story: 'Мастер по ремонту просит короткую справку. Создай на рабочем столе pc.txt, где есть имя компьютера, название ОС и полный объем памяти. Весь systeminfo туда не вываливай: не больше пяти строк.',
      check: c => {
        const n = c.shell.fs.get(`${D}\\pc.txt`)
        if (n?.type !== 'file') return false
        const lines = n.content.split(/\r?\n/).filter(l => l.trim())
        return lines.length <= 5 && /DESKTOP-CMD/.test(n.content) && /Название ОС/.test(n.content) && /Полный объем/.test(n.content)
      },
      hints: ['Имя дает hostname, остальное systeminfo с фильтром.', 'findstr /c: умеет искать несколько фраз сразу, а >> дописывает в файл.', 'hostname > Desktop\\pc.txt\nsysteminfo | findstr /c:"Название ОС" /c:"Полный объем" >> Desktop\\pc.txt'],
      par: 2,
      solution: 'hostname > Desktop\\pc.txt\nsysteminfo | findstr /c:"Название ОС" /c:"Полный объем" >> Desktop\\pc.txt'
    },
    {
      id: 'w6-m5',
      title: 'Тревожная кнопка',
      story: 'Вирус-шутник запланировал выключение компьютера через 60 секунд и заодно запустил screamer.exe. Останови выключение, пока не поздно, и закрой шутника.',
      setup: { prepare: sh => { sh.sys.shutdown = 'выключение через 60 с'; sh.processes.push(hung('screamer.exe', 6400, 50_000)) } },
      check: c => c.shell.sys.shutdown === null && !c.shell.processes.some(p => p.name === 'screamer.exe'),
      hints: ['Сначала отмена выключения, она важнее.', 'shutdown /a, а шутник завис, значит нужен /f.', 'shutdown /a\ntaskkill /f /im screamer.exe'],
      par: 2,
      solution: 'shutdown /a\ntaskkill /f /im screamer.exe'
    },
    {
      id: 'w6-m6',
      title: 'Генеральный ремонт',
      story: 'После сбоя питания Windows ведет себя странно, а флешка E: выдает ошибки. Почини системные файлы и исправь флешку. Окно сейчас обычное, без прав администратора.',
      setup: {
        prepare: sh => {
          sh.sys.corrupt = ['C:\\Windows\\System32\\notepad.exe', 'C:\\Windows\\System32\\cmd.exe']
          sh.sys.badSectors = true
        }
      },
      check: c => !c.shell.sys.corrupt.length && !c.shell.sys.badSectors,
      hints: ['Обеим командам нужны права администратора.', 'runas /user:Администратор cmd, потом sfc /scannow и chkdsk с ключом исправления.', 'runas /user:Администратор cmd\n12345\nsfc /scannow\nchkdsk E: /f'],
      par: 4,
      solution: 'runas /user:Администратор cmd\n12345\nsfc /scannow\nchkdsk E: /f'
    }
  ]
}
