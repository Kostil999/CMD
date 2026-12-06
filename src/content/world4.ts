import type { World } from './types'
import { HOME, ran, ranWith, outputHas, all, lineMatches, isFile, fileHas, ranBatch, runScript, filesIn } from './checks'

const D = `${HOME}\\Desktop`
const S = `${HOME}\\Documents\\Скрипты`

const envIs = (name: string, test: (v: string | undefined) => boolean) => (c: { shell: { env: Record<string, string> } }) => test(c.shell.env[name.toUpperCase()])

export const world4: World = {
  id: 'w4',
  title: 'Переменные и скрипты',
  tagline: 'set, %переменные%, bat-файлы, параметры, if, for и goto',
  glyph: '%x%',
  theme: 'win95',
  lessons: [
    {
      id: 'w4-l1',
      title: 'Переменные',
      teaches: ['set', '%name%'],
      steps: [
        {
          text: '**Переменная** это имя, за которым хранится значение. В cmd ее создают командой `set`: `set name=Аня`.\n\nПробелы вокруг знака = лучше не ставить: они станут частью имени или значения.',
          task: 'Создай переменную name со своим именем.',
          hint: 'set name=Костя',
          check: envIs('name', v => !!v && v.trim().length > 0)
        },
        {
          text: 'Чтобы подставить значение, имя заключают в знаки процента: `%name%`. Cmd заменит его на значение еще до выполнения команды.',
          task: 'Выведи приветствие со своим именем через %name%.',
          hint: 'echo Привет, %name%!',
          check: c => c.last.some(x => x.name === 'echo') && !!c.shell.env.NAME && c.result.lines.some(l => l.text.includes(c.shell.env.NAME)),
          done: 'Это основа всех скриптов: одно значение, используемое много раз.'
        },
        {
          text: 'В Windows уже есть десятки готовых переменных: `%USERNAME%` имя пользователя, `%USERPROFILE%` его папка, `%CD%` текущая папка, `%DATE%` и `%TIME%` дата и время.',
          task: 'Выведи сегодняшнюю дату через переменную.',
          hint: 'echo %DATE%',
          check: all(ran('echo'), outputHas(/\d\d\.\d\d\.\d{4}/))
        },
        {
          text: '`set` без параметров покажет все переменные, а `set` с началом имени только подходящие.',
          task: 'Выведи все переменные, имена которых начинаются на USER.',
          hint: 'set user',
          check: all(ranWith('set', /^user$/i), outputHas(/USERNAME=/))
        },
        {
          text: 'Если после знака = ничего не написать, переменная удалится.',
          task: 'Удали переменную name.',
          hint: 'set name=',
          check: envIs('name', v => v === undefined),
          done: 'Переменные живут только в этом окне cmd. Закроешь окно, и они исчезнут.'
        }
      ]
    },
    {
      id: 'w4-l2',
      title: 'Калькулятор',
      teaches: ['set /a', '%RANDOM%'],
      steps: [
        {
          text: 'С ключом `/a` команда set считает: `set /a 2+2`. Работают + - * / (деление целое), % (остаток) и скобки.',
          task: 'Посчитай, сколько будет 7 умножить на 6.',
          hint: 'set /a 7*6',
          check: all(ranWith('set', /^\/a/i), outputHas(/^42$/))
        },
        {
          text: 'Результат можно сохранить в переменную: `set /a имя=выражение`, например `set /a sum=12+30`. Внутри set /a знаки процента вокруг имен даже не нужны.',
          task: 'Сохрани в переменную total разницу 100 и 35.',
          hint: 'set /a total=100-35',
          check: envIs('total', v => v === '65')
        },
        {
          text: 'Есть и короткие формы: `set /a sum+=5` прибавит 5 к текущему значению sum. Так же работают -= *= /=.',
          task: 'Увеличь total на 10.',
          hint: 'set /a total+=10',
          check: envIs('total', v => v === '75')
        },
        {
          text: '`%RANDOM%` каждый раз дает случайное число от 0 до 32767. Остаток от деления на 6 плюс 1 превращает его в бросок кубика.',
          task: 'Брось кубик: сохрани в переменную dice случайное число от 1 до 6.',
          hint: 'set /a dice=%RANDOM% % 6 + 1',
          check: envIs('dice', v => !!v && +v >= 1 && +v <= 6),
          done: 'Брось еще пару раз стрелкой вверх. Пригодится для игр в скриптах.'
        }
      ]
    },
    {
      id: 'w4-l3',
      title: 'Первый скрипт',
      teaches: ['.bat', 'notepad', '@echo off', 'pause'],
      setup: { cwd: D },
      steps: [
        {
          text: '**Пакетный файл** (bat-файл) это обычный текстовый файл с расширением .bat, где по строке записаны команды. Запускаешь его, и cmd выполняет их по порядку. Так автоматизируют рутину.\n\nПисать скрипт удобнее всего в Блокноте: `notepad hello.bat` откроет редактор прямо здесь.'
        },
        {
          text: 'Создадим скрипт из одной строки. Внутри файла должна оказаться команда, которая что-то выводит, например `echo текст`. Положить ее туда можно двумя способами.\n\n**Через Блокнот.** Набери в терминале `notepad имя.bat`. Откроется окно Блокнота: впиши в него строку команды и нажми Сохранить.\n\n**Одной командой в терминале:** `echo строка> имя.bat`. Первое `echo` выполняется сразу и печатает все, что написано после него. Знак `>` отправляет напечатанное не на экран, а в файл. Если сама строка тоже начинается с echo, получится два echo подряд: например, `echo echo Пока> bye.bat` положит в bye.bat строку `echo Пока`, а выполнится она уже при запуске скрипта.',
          task: 'Создай на рабочем столе hello.bat, который выводит Привет из скрипта.',
          hint: 'echo echo Привет из скрипта> hello.bat',
          check: fileHas(`${D}\\hello.bat`, /echo\s+\S/i)
        },
        {
          text: 'Чтобы запустить скрипт, достаточно написать его имя. Расширение .bat можно не указывать.',
          task: 'Запусти hello.',
          hint: 'hello',
          check: ranBatch,
          done: 'Заметил? Cmd сначала показал саму команду echo, а потом ее результат. Сейчас это исправим.'
        },
        {
          text: 'В начало скриптов почти всегда пишут `@echo off`. echo off выключает показ команд, а @ прячет и саму эту строку.\n\nКак сделать ее первой строкой:\n\n**В Блокноте:** открой файл через notepad, поставь курсор в самое начало, впиши строку, нажми Enter и Сохранить.\n\n**Через echo** в начало файла дописать нельзя: `>` создает файл заново, а `>>` дописывает только в конец. Поэтому файл пишут с нуля, по команде на строку:\n\n`echo первая строка> имя.bat` (одна стрелка: файл создается заново)\n`echo следующая строка>> имя.bat` (две стрелки: строка уходит в конец)\n\nПосле этого запусти скрипт по имени.',
          task: 'Сделай первой строкой hello.bat команду @echo off и запусти скрипт снова.',
          hint: 'echo @echo off> hello.bat\necho echo Привет из скрипта>> hello.bat\nhello',
          check: all(ranBatch, fileHas(`${D}\\hello.bat`, /^\s*@echo off/i), c => !c.result.lines.some(l => />echo /i.test(l.text))),
          done: 'Теперь вывод чистый, как у настоящей программы.'
        },
        {
          text: 'Строки, которые начинаются с `rem` или `::`, это **комментарии**: пометки для себя, cmd их пропускает. Дописать комментарий в конец файла можно так же, через две стрелки: `echo rem текст>> имя.bat`.',
          task: 'Добавь в конец hello.bat комментарий через rem и запусти скрипт. На экране комментария быть не должно.',
          hint: 'echo rem мой первый скрипт>> hello.bat\nhello',
          check: all(ranBatch, fileHas(`${D}\\hello.bat`, /^\s*(rem\s|::)/im), c => !c.result.lines.some(l => /rem /i.test(l.text)))
        },
        {
          text: '`pause` останавливает скрипт и ждет нажатия клавиши. Допиши ее последней строкой тем же способом, через `>>`.',
          task: 'Добавь в конец hello.bat команду pause и запусти.',
          hint: 'echo pause>> hello.bat\nhello',
          check: all(ranBatch, c => !!c.result.ask && /продолжения/i.test(c.result.ask)),
          done: 'Нажми Enter, чтобы продолжить. Твой первый скрипт готов.'
        }
      ]
    },
    {
      id: 'w4-l4',
      title: 'Параметры и вопросы',
      teaches: ['%1', 'set /p'],
      setup: { cwd: D },
      steps: [
        {
          text: 'Скрипту можно передать **параметры**: `greet Аня`. Внутри скрипта первый параметр доступен как `%1`, второй как `%2`, все сразу как `%*`.'
        },
        {
          text: 'Сделаем приветствие с именем из параметра. Строки пишутся так же, как в прошлом уроке: первая через `>`, следующие через `>>`, по одной команде в терминале.\n\nЕсли записать `%1` через echo, он попадет в файл как есть. Например, скрипт со строкой `echo Пока, %1` при запуске `bye Аня` выведет Пока, Аня.',
          task: 'Создай greet.bat, который выводит Привет, %1! и запусти его с любым именем.',
          hint: 'echo @echo off> greet.bat\necho echo Привет, %1!>> greet.bat\ngreet Аня',
          check: all(ranBatch, outputHas(/^Привет, \S+!$/))
        },
        {
          text: '`set /p` задает вопрос и ждет ответа: `set /p переменная=Текст вопроса `. Ответ попадет в переменную, а дальше ее подставляют как обычно: `%переменная%`. Например, `set /p city=Где живешь? ` сохранит ответ в city.\n\nПробел в конце вопроса нужен, чтобы ответ не прилип к знаку вопроса.\n\nСкрипт можно написать в Блокноте (notepad, потом Сохранить) или через echo: первая строка с `>`, остальные с `>>`.\n\nКогда запустишь `ask`, скрипт остановится на вопросе. Ответ пиши в то же поле ввода и жми Enter.',
          task: 'Создай ask.bat: он спрашивает имя через set /p и отвечает Рад знакомству, имя! Запусти и ответь.',
          hint: 'echo @echo off> ask.bat\necho set /p name=Как тебя зовут? >> ask.bat\necho echo Рад знакомству, %name%!>> ask.bat\nask\nКостя',
          check: outputHas(/Рад знакомству, \S+/),
          done: 'Скрипт поговорил с тобой. Теперь научим его принимать решения.'
        }
      ]
    },
    {
      id: 'w4-l5',
      title: 'Условия',
      teaches: ['if', 'else', 'exist', 'errorlevel'],
      setup: { cwd: `${HOME}\\Documents` },
      steps: [
        {
          text: '`if` выполняет команду, только если условие верно. Самое частое условие: есть ли файл.\n\n`if exist файл команда`\n\nНапример, `if exist list.txt echo Есть` выведет Есть, только если list.txt лежит в текущей папке.',
          task: 'Проверь, есть ли notes.txt, и если есть, выведи Файл на месте.',
          hint: 'if exist notes.txt echo Файл на месте',
          check: all(ran('if'), outputHas(/файл на месте/i))
        },
        {
          text: 'Для двух вариантов есть `else`. Обе ветки берутся в скобки и пишутся на одной строке:\n\n`if exist a.txt (echo есть) else (echo нет)`',
          task: 'Проверь файл old.txt: выведи есть или нет.',
          hint: 'if exist old.txt (echo есть) else (echo нет)',
          check: all(lineMatches(/else/i), outputHas(/^нет$/i))
        },
        {
          text: 'Строки сравнивают через двойное равно: `if "%color%"=="синий" echo Угадал`. Кавычки спасают, если переменная пустая. Ключ `/i` отключает учет регистра.',
          task: 'Задай переменную pass=1234 и одной командой if выведи Доступ открыт, если пароль верный.',
          hint: 'set pass=1234\nif "%pass%"=="1234" echo Доступ открыт',
          check: all(ran('if'), outputHas(/доступ открыт/i))
        },
        {
          text: 'Числа сравнивают словами: EQU равно, NEQ не равно, LSS меньше, LEQ меньше или равно, GTR больше, GEQ больше или равно.',
          task: 'Задай age=20 и выведи Взрослый, если age больше или равно 18.',
          hint: 'set age=20\nif %age% GEQ 18 echo Взрослый',
          check: all(ranWith('if', /\b(GEQ|GTR)\b/i), outputHas(/взрослый/i))
        },
        {
          text: 'Каждая команда оставляет **код возврата** в `%ERRORLEVEL%`: 0 значит успех, другое число ошибка. `if errorlevel 1` срабатывает при коде 1 и больше.',
          task: 'Выполни cd в несуществующую папку, а затем через if errorlevel выведи Ошибка.',
          hint: 'cd нетпапки\nif errorlevel 1 echo Ошибка',
          check: all(ranWith('if', /errorlevel/i), outputHas(/ошибка/i)),
          done: 'Так скрипты понимают, удалась ли предыдущая команда.'
        }
      ]
    },
    {
      id: 'w4-l6',
      title: 'Циклы',
      teaches: ['for', 'for /l', '%%i'],
      setup: {
        cwd: `${HOME}\\Pictures`,
        files: { 'Users\\user\\Pictures\\img1.jpg': 'x', 'Users\\user\\Pictures\\img2.jpg': 'x', 'Users\\user\\Pictures\\img3.jpg': 'x', 'Users\\user\\Pictures\\список.txt': 'море\r\nгоры\r\nлес\r\n' }
      },
      steps: [
        {
          text: '`for` повторяет команду для каждого элемента набора:\n\n`for %i in (a b c) do echo %i`\n\n%i это переменная цикла: на каждом круге в ней новое значение.',
          task: 'Выведи через for слова раз, два, три.',
          hint: 'for %i in (раз два три) do echo %i',
          check: all(ran('for'), outputHas(/^три$/))
        },
        {
          text: 'Cmd показывает каждую команду перед выполнением. Знак @ перед командой это убирает. А если в наборе шаблон с *, for переберет подходящие файлы.',
          task: 'Выведи имена всех jpg-файлов без лишних строк.',
          hint: 'for %f in (*.jpg) do @echo %f',
          check: all(lineMatches(/do\s+@/i), outputHas(/img3\.jpg/i))
        },
        {
          text: '`for /l` перебирает числа: `(начало,шаг,конец)`.',
          task: 'Выведи числа от 1 до 10.',
          hint: 'for /l %n in (1,1,10) do @echo %n',
          check: all(ranWith('for', /\/l/i), outputHas(/^10$/))
        },
        {
          text: '`for /f` перебирает **строки файла**: в скобках пишут имя файла, и на каждом круге в переменную попадает очередная строка.\n\n`for /f %s in (файл) do команда %s`\n\nНапример, `for /f %s in (друзья.txt) do @echo Привет, %s` поздоровается с каждым из списка.\n\nТочнее, попадает первое слово строки. Для списков из одного слова на строку (сайты, имена) этого как раз хватает.',
          task: 'Выведи через for /f все строки файла список.txt.',
          hint: 'for /f %s in (список.txt) do @echo %s',
          check: all(ranWith('for', /\/f/i), outputHas(/^лес$/))
        },
        {
          text: 'Цикл делает и настоящую работу. Внутри цикла можно разобрать имя файла на части:\n\n`%~nf` имя без расширения (img1)\n`%~xf` расширение с точкой (.jpg)\n\nИз этих частей собирается новое имя. Например, `копия_%~nf%~xf` из img1.jpg даст копия_img1.jpg. Если в имени бывают пробелы, бери имена в кавычки.',
          task: 'Переименуй все jpg так, чтобы в конце имени, перед расширением, добавилось _отпуск (img1.jpg станет img1_отпуск.jpg).',
          hint: 'for %f in (*.jpg) do @ren "%f" "%~nf_отпуск%~xf"',
          check: c => { const n = filesIn(`${HOME}\\Pictures`, c).filter(x => /\.jpg$/i.test(x)); return n.length === 3 && n.every(x => /^img\d_отпуск\.jpg$/i.test(x)) },
          done: 'Три файла за одну строку. Представь, что их тысяча.'
        },
        {
          text: 'Важное отличие: **внутри bat-файла** переменная цикла пишется с двумя процентами: `%%f`. В командной строке с одним.\n\nСтроку в файл пишут через echo, как раньше, и при записи `%%f` попадет в файл как есть. Потом скрипт запускают по имени.',
          task: 'Создай list.bat с одной строкой: @for %%f in (*.jpg) do @echo %%f и запусти его.',
          hint: 'echo @for %%f in (*.jpg) do @echo %%f> list.bat\nlist',
          check: all(ranBatch, outputHas(/\.jpg$/i))
        }
      ]
    },
    {
      id: 'w4-l7',
      title: 'Метки и меню',
      teaches: ['goto', ':метка', 'goto :eof'],
      setup: { cwd: S, files: { 'Users\\user\\Documents\\Скрипты\\': null } },
      steps: [
        {
          text: '**Метка** это строка в скрипте, которая начинается с двоеточия: `:menu`. Команда `goto menu` переносит выполнение к ней. `goto :eof` сразу завершает скрипт.\n\nС goto делают повторы и меню.'
        },
        {
          text: 'Сначала одна ловушка. Когда пишешь строку в файл через echo, знаки `>`, `<`, `|` и `&` cmd выполняет сразу, и до файла они не доходят. Чтобы знак попал в файл, перед ним ставят `^`.\n\nНапример, `echo ver ^> v.txt> v.bat` запишет в v.bat строку `ver > v.txt`. Стрелка с `^` ушла в файл как текст, а последняя, без `^`, сработала как обычно. В Блокноте `^` не нужен: там ты пишешь строку как есть.',
          task: 'Создай через echo save.bat со строкой dir > list.txt, запусти его и убедись, что появился list.txt.',
          hint: 'echo dir ^> list.txt> save.bat\nsave',
          check: all(ranBatch, isFile(`${S}\\list.txt`), fileHas(`${S}\\save.bat`, /dir\s*>\s*list\.txt/i))
        },
        {
          text: 'Собери меню из того, что уже знаешь. Скрипт идет так:\n\n1. метка начала меню, `:имя`\n2. пункты меню через echo\n3. вопрос через `set /p переменная=Текст `\n4. по строке `if "%переменная%"=="номер" команда` на каждый пункт\n5. в конце `goto имя`, чтобы вернуться к меню\n\nВремя без вопроса выводит `time /t`. Удобнее писать в Блокноте (notepad, потом Сохранить), но можно и через echo: первая строка с `>`, остальные с `>>`.\n\nКогда запустишь скрипт, ответы на вопрос пиши в то же поле ввода.',
          task: 'Создай menu.bat: он показывает пункты 1 - время и 2 - выход и спрашивает выбор. На 1 выводит время и снова показывает меню, на 2 завершается. Запусти, выбери 1, потом 2.',
          hint: 'echo @echo off> menu.bat\necho :menu>> menu.bat\necho echo 1 - время>> menu.bat\necho echo 2 - выход>> menu.bat\necho set /p choice=Выбор: >> menu.bat\necho if "%choice%"=="1" time /t>> menu.bat\necho if "%choice%"=="2" goto :eof>> menu.bat\necho goto menu>> menu.bat\nmenu\n1\n2',
          check: c => c.last.some(x => x.name === '<answer>') && c.shell.frames.length === 0 && !c.shell.pending && c.all.some(x => x.kind === 'batch') && c.all.filter(x => x.name === '<answer>').length >= 2,
          done: 'Это уже маленькая программа с меню. Мир скриптов пройден, впереди испытание.'
        }
      ]
    }
  ],
  missions: [
    {
      id: 'w4-m1',
      title: 'Визитка',
      story: 'Создай на рабочем столе card.bat. При запуске он должен вывести любую строку о тебе и сегодняшнюю дату, без показа самих команд.',
      setup: { cwd: D },
      check: c => {
        if (!isFile(`${D}\\card.bat`)(c) || !ranBatch(c)) return false
        const r = runScript(c, 'card')
        return !!r && /\d\d\.\d\d\.\d{4}/.test(r.out) && !/>/.test(r.out)
      },
      hints: ['Первая строка прячет команды.', 'Дата лежит в переменной DATE.', 'echo @echo off> card.bat\necho echo Я учу cmd>> card.bat\necho echo Сегодня %DATE%>> card.bat\ncard'],
      par: 4,
      solution: 'echo @echo off> card.bat\necho echo Я учу cmd>> card.bat\necho echo Сегодня %DATE%>> card.bat\ncard'
    },
    {
      id: 'w4-m2',
      title: 'Копия одной кнопкой',
      story: 'В Documents создай backup.bat: он кладет копии всех .txt файлов в папку backup и создает ее, если ее нет. Скрипт должен спокойно запускаться много раз подряд, без ошибок. Запусти его.',
      setup: { cwd: `${HOME}\\Documents` },
      check: c => {
        if (!ranBatch(c) || !isFile(`${HOME}\\Documents\\backup\\notes.txt`)(c)) return false
        const again = runScript(c, 'backup', ['a', 'a'])
        return !!again && !again.err.trim()
      },
      hints: ['Создавать папку нужно, только если ее нет.', 'if not exist backup md backup, а для копирования без вопросов ключ /y.', 'echo @echo off> backup.bat\necho if not exist backup md backup>> backup.bat\necho copy /y *.txt backup>> backup.bat\nbackup'],
      par: 4,
      solution: 'echo @echo off> backup.bat\necho if not exist backup md backup>> backup.bat\necho copy /y *.txt backup>> backup.bat\nbackup'
    },
    {
      id: 'w4-m3',
      title: 'Двадцать строк',
      story: 'Одной командой создай файл числа.txt с числами от 1 до 20, каждое на своей строке. Осторожно с ловушкой: в cmd запись 1>> означает не число 1, а перенаправление.',
      setup: { cwd: D },
      check: c => {
        const n = c.shell.fs.get(`${D}\\числа.txt`)
        if (n?.type !== 'file') return false
        const lines = n.content.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
        return lines.length === 20 && lines.every((l, i) => l === String(i + 1))
      },
      hints: ['Нужен цикл по числам.', 'for /l и дозапись >> в файл. Поставь пробел перед >>, чтобы цифра не слиплась со стрелкой.', 'for /l %i in (1,1,20) do @echo %i >> числа.txt'],
      par: 1,
      solution: 'for /l %i in (1,1,20) do @echo %i >> числа.txt'
    },
    {
      id: 'w4-m4',
      title: 'Привратник',
      story: 'Создай pass.bat: он спрашивает пароль. Если ввели secret, пишет Добро пожаловать, иначе Доступ запрещен. Запусти и проверь.',
      setup: { cwd: D },
      check: c => {
        if (!isFile(`${D}\\pass.bat`)(c) || !c.all.some(x => x.kind === 'batch')) return false
        const ok = runScript(c, 'pass', ['secret'])
        const bad = runScript(c, 'pass', ['qwerty'])
        return !!ok && !!bad && /добро пожаловать/i.test(ok.out) && !/доступ запрещен/i.test(ok.out) && /доступ запрещен/i.test(bad.out) && !/добро пожаловать/i.test(bad.out)
      },
      hints: ['Три строки: @echo off, вопрос через set /p, проверка через if с else.', 'if "%p%"=="secret" (echo ...) else (echo ...)', 'echo @echo off> pass.bat\necho set /p p=Пароль: >> pass.bat\necho if "%p%"=="secret" (echo Добро пожаловать) else (echo Доступ запрещен)>> pass.bat\npass\nsecret'],
      par: 4,
      solution: 'echo @echo off> pass.bat\necho set /p p=Пароль: >> pass.bat\necho if "%p%"=="secret" (echo Добро пожаловать) else (echo Доступ запрещен)>> pass.bat\npass\nsecret'
    },
    {
      id: 'w4-m5',
      title: 'Сортировщик',
      story: 'Наведи порядок в Downloads: каждый файл должен оказаться в папке, названной по его расширению (jpg, txt, exe). Точка в начале имени папки допускается. Лишних файлов в корне Downloads остаться не должно.',
      setup: { cwd: `${HOME}\\Downloads` },
      check: c => {
        const fs = c.shell.fs
        const root = `${HOME}\\Downloads`
        if (filesIn(root, c).length) return false
        const want: Record<string, string> = { 'photo_01.jpg': 'jpg', 'photo_02.jpg': 'jpg', 'setup.exe': 'exe', 'readme.txt': 'txt' }
        return Object.entries(want).every(([f, ext]) => fs.isFile(`${root}\\${ext}\\${f}`) || fs.isFile(`${root}\\.${ext}\\${f}`))
      },
      hints: ['Два цикла: сначала папки, потом перенос. Расширение дает %~xf.', 'for %f in (*) do @md %~xf 2>nul', 'for %f in (*) do @md %~xf 2>nul\nfor %f in (*) do @move %f %~xf'],
      par: 2,
      solution: 'for %f in (*) do @md %~xf 2>nul\nfor %f in (*) do @move %f %~xf'
    }
  ]
}

