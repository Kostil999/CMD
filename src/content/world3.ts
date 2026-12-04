import type { World } from './types'
import { HOME, ran, ranWith, fileHas, outputHas, all, lineMatches } from './checks'

const L = `${HOME}\\Documents\\Логи`

const logFiles = {
  'Users\\user\\Documents\\Логи\\server.log': [
    '08:00 INFO запуск сервера',
    '08:01 INFO подключен пользователь anna',
    '08:05 ERROR нет связи с базой',
    '08:06 INFO повтор подключения',
    '08:07 WARNING медленный ответ базы',
    '08:10 ERROR таймаут запроса',
    '08:15 INFO подключен пользователь oleg',
    '08:20 error диск почти заполнен',
    ''
  ].join('\r\n'),
  'Users\\user\\Documents\\Логи\\имена.txt': ['Олег', 'Анна', 'Виктор', 'Борис', 'Галина', ''].join('\r\n')
}

export const world3: World = {
  id: 'w3',
  title: 'Поток данных',
  tagline: 'Перенаправление, конвейеры, поиск по тексту и цепочки команд',
  glyph: '|',
  theme: 'phosphor',
  lessons: [
    {
      id: 'w3-l1',
      title: 'Вывод в файл',
      teaches: ['>', '>>', 'nul'],
      setup: { cwd: `${HOME}\\Documents` },
      steps: [
        {
          text: 'Ты уже писал в файл через echo. Но `>` работает с **любой** командой: все, что она напечатала бы на экран, уйдет в файл.\n\n`dir > список.txt` сохранит список файлов.',
          task: 'Сохрани список файлов Documents в файл содержимое.txt.',
          hint: 'dir > содержимое.txt',
          check: fileHas(`${HOME}\\Documents\\содержимое.txt`, /Содержимое папки/)
        },
        {
          text: 'Так удобно делать отчеты. Например, сохранить сетевые настройки, чтобы отправить их мастеру.',
          task: 'Допиши в конец содержимое.txt результат команды ver.',
          hint: 'ver >> содержимое.txt',
          check: fileHas(`${HOME}\\Documents\\содержимое.txt`, /Microsoft Windows/)
        },
        {
          text: 'Ошибки идут по отдельному каналу, и обычная стрелка их не ловит. Для ошибок пишут `2>`.\n\nА специальное имя `nul` это "черная дыра": все, что туда отправлено, пропадает. `dir nope 2> nul` промолчит, даже если папки nope нет.',
          task: 'Выполни cd несуществующая_папка так, чтобы на экране не было сообщения об ошибке.',
          hint: 'cd нетпапки 2> nul',
          check: c => c.last.some(x => x.name === 'cd' && x.code !== 0) && c.result.lines.every(l => l.kind !== 'err'),
          done: 'Тишина. В скриптах это часто используют, чтобы не пугать пользователя.'
        }
      ]
    },
    {
      id: 'w3-l2',
      title: 'Конвейер',
      teaches: ['|', 'find', 'sort'],
      setup: { cwd: L, files: logFiles },
      steps: [
        {
          text: 'Вертикальная черта `|` это **конвейер** (pipe). Вывод первой команды не печатается, а передается на вход второй.\n\n`команда1 | команда2`'
        },
        {
          text: '`sort` сортирует строки по алфавиту. Можно дать ей файл, а можно передать текст через конвейер.',
          task: 'Выведи имена из имена.txt по алфавиту, используя type и конвейер.',
          hint: 'type имена.txt | sort',
          check: all(c => c.last.length >= 2 && c.last[0].name === 'type' && c.last[1].name === 'sort', outputHas(/^Анна$/))
        },
        {
          text: '`find "текст"` оставляет только строки, где есть этот текст. Текст обязательно в кавычках.',
          task: 'Найди в server.log все строки с ERROR.',
          hint: 'find "ERROR" server.log',
          check: all(ran('find'), outputHas(/ERROR/))
        },
        {
          text: 'Заметил, что строка с маленьким error не нашлась? find различает регистр. Ключ `/i` это исправляет.',
          task: 'Найди все ошибки независимо от регистра букв.',
          hint: 'find /i "error" server.log',
          check: all(ranWith('find', /\/i/i), outputHas(/диск почти/))
        },
        {
          text: 'Самое мощное: find в конвейере. `tasklist` показывает запущенные программы, а `tasklist | find "chrome"` только хром.',
          task: 'Узнай, запущен ли notepad.exe, через tasklist и find.',
          hint: 'tasklist | find "notepad"',
          check: all(c => c.last.some(x => x.name === 'tasklist') && c.last.some(x => x.name === 'find'), outputHas(/notepad/i))
        },
        {
          text: 'Ключ `/c` вместо самих строк выводит их количество.',
          task: 'Посчитай, сколько раз в server.log подключались пользователи (строки со словом пользователь).',
          hint: 'find /c "пользователь" server.log',
          check: all(ranWith('find', /\/c/i), outputHas(/: 2$|^2$/))
        }
      ]
    },
    {
      id: 'w3-l3',
      title: 'Если получилось',
      teaches: ['&', '&&', '||'],
      setup: { cwd: HOME },
      steps: [
        {
          text: 'Несколько команд можно написать в одну строку:\n\n`&` выполнит обе по очереди, что бы ни случилось.\n`&&` выполнит вторую, **только если первая прошла успешно**.\n`||` выполнит вторую, **только если первая упала**.'
        },
        {
          text: 'Попробуем самое простое.',
          task: 'Одной строкой очисти экран и выведи версию Windows.',
          hint: 'cls & ver',
          check: all(ran('cls'), ran('ver'))
        },
        {
          text: 'Классический прием: создать папку и сразу в нее перейти.',
          task: 'Создай папку Учеба и перейди в нее одной строкой через &&.',
          hint: 'md Учеба && cd Учеба',
          check: all(lineMatches(/&&/), c => c.shell.cwd.toLowerCase() === `${HOME}\\Учеба`.toLowerCase())
        },
        {
          text: 'А теперь с запасным вариантом. Если папки нет, cd упадет и сработает часть после `||`.',
          task: 'Напиши строку: перейти в папку Секрет, а если не вышло, вывести текст Папки нет.',
          hint: 'cd Секрет || echo Папки нет',
          check: all(lineMatches(/\|\|/), outputHas(/папки нет/i)),
          done: 'Это уже настоящая логика. В четвертом мире из таких строк будем собирать скрипты.'
        }
      ]
    }
  ],
  missions: [
    {
      id: 'w3-m1',
      title: 'Отчет для админа',
      story: 'Админ просит файл ошибки.txt в папке Логи, где будут только строки server.log с ошибками. Любой регистр: и ERROR, и error.',
      setup: { cwd: L, files: logFiles },
      check: c => {
        const n = c.shell.fs.get(`${L}\\ошибки.txt`)
        if (n?.type !== 'file') return false
        const lines = n.content.split(/\r?\n/).filter(l => /\d\d:\d\d/.test(l))
        return lines.length === 3 && lines.every(l => /error/i.test(l))
      },
      hints: ['Нужен поиск без учета регистра и перенаправление в файл.', 'find /i ... > ...', 'find /i "error" server.log > ошибки.txt'],
      par: 1,
      solution: 'find /i "error" server.log > ошибки.txt'
    },
    {
      id: 'w3-m2',
      title: 'Алфавитный порядок',
      story: 'Создай файл отсортировано.txt с именами из имена.txt, но в обратном алфавитном порядке (от Я к А).',
      setup: { cwd: L, files: logFiles },
      check: c => {
        const n = c.shell.fs.get(`${L}\\отсортировано.txt`)
        if (n?.type !== 'file') return false
        return n.content.split(/\r?\n/).filter(Boolean).join(',') === 'Олег,Галина,Виктор,Борис,Анна'
      },
      hints: ['sort умеет переворачивать, загляни в sort /?', 'Ключ /r', 'sort /r имена.txt > отсортировано.txt'],
      par: 1,
      solution: 'sort /r имена.txt > отсортировано.txt'
    },
    {
      id: 'w3-m3',
      title: 'Счетчик предупреждений',
      story: 'Сколько в server.log строк, где есть ERROR или WARNING (большими буквами)? Выведи только число. Подсказка: find ищет одно слово, а у findstr слова через пробел ищутся по ИЛИ.',
      setup: { cwd: L, files: logFiles },
      check: all(c => c.last.some(x => x.name === 'findstr') && c.last.some(x => x.name === 'find'), outputHas(/^3$/)),
      hints: ['findstr "ERROR WARNING" server.log найдет нужные строки.', 'Теперь передай их в find /c и посчитай. Но что искать? Подойдет любой текст, который есть в каждой строке, например двоеточие.', 'findstr "ERROR WARNING" server.log | find /c ":"'],
      par: 1,
      solution: 'findstr "ERROR WARNING" server.log | find /c ":"'
    },
    {
      id: 'w3-m4',
      title: 'Надежный запуск',
      story: 'Одной строкой: перейди в папку Архив, если она есть. Если ее нет, создай ее и перейди в нее. Начинаешь из домашней папки, Архива пока нет.',
      setup: { cwd: HOME },
      check: all(c => c.shell.cwd.toLowerCase() === `${HOME}\\Архив`.toLowerCase(), lineMatches(/\|\|/)),
      hints: ['cd Архив || ...', 'После || нужна еще одна цепочка: создать и перейти.', 'cd Архив 2>nul || md Архив && cd Архив'],
      par: 1,
      solution: 'cd Архив 2>nul || md Архив && cd Архив'
    }
  ]
}

