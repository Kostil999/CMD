import type { World } from './types'
import { HOME, ran, ranWith, isDir, isFile, missing, fileHas, all, filesIn } from './checks'

const D = `${HOME}\\Desktop`
const P = `${HOME}\\Documents\\Проект`

export const world2: World = {
  id: 'w2',
  title: 'Файлы и папки',
  tagline: 'Создавать, копировать, переименовывать, перемещать и удалять',
  glyph: 'md',
  theme: 'amber',
  lessons: [
    {
      id: 'w2-l1',
      title: 'Своя папка',
      teaches: ['md', 'rd'],
      setup: { cwd: D },
      steps: [
        {
          text: '`md` (make directory) создает папку. Пишешь `md` и имя новой папки.',
          task: 'Создай на рабочем столе папку Игры.',
          hint: 'md Игры',
          check: isDir(`${D}\\Игры`),
          done: 'Готово. Проверить можно через dir.'
        },
        {
          text: 'md умеет строить сразу целую цепочку папок: `md a\\b\\c` создаст все три, одну внутри другой.',
          task: 'Одной командой создай папку Игры\\Ретро\\Сохранения.',
          hint: 'md Игры\\Ретро\\Сохранения',
          check: isDir(`${D}\\Игры\\Ретро\\Сохранения`)
        },
        {
          text: 'А еще можно создать несколько папок за раз, перечислив их через пробел: `md Фото Видео Музыка`.',
          task: 'Создай на рабочем столе папки Фото и Видео одной командой.',
          hint: 'md Фото Видео',
          check: all(isDir(`${D}\\Фото`), isDir(`${D}\\Видео`), c => c.last.some(x => x.name === 'md' || x.name === 'mkdir'))
        },
        {
          text: '`rd` (remove directory) удаляет папку. Но только **пустую**, это защита от случайностей.',
          task: 'Удали папку Видео.',
          hint: 'rd Видео',
          check: missing(`${D}\\Видео`)
        },
        {
          text: 'Если в папке что-то есть, rd откажется. Для удаления вместе с содержимым есть ключ `/s`. cmd переспросит, уверен ли ты: ответь `Y`.\n\nОсторожно: в реальной системе такие папки **не попадают в корзину**, они удаляются насовсем.',
          task: 'Удали папку Игры целиком, со всем, что внутри.',
          hint: 'rd /s Игры, потом Y',
          check: missing(`${D}\\Игры`),
          done: 'Ключ /q убирает вопрос, но им стоит пользоваться только когда точно уверен.'
        }
      ]
    },
    {
      id: 'w2-l2',
      title: 'Файлы из ничего',
      teaches: ['echo >', 'echo >>', 'type'],
      setup: { cwd: D },
      steps: [
        {
          text: 'Знак `>` перенаправляет вывод команды в файл. Вместо экрана текст уходит в файл, а если файла нет, он создается.\n\n`echo Привет > hello.txt` создаст файл hello.txt со словом Привет.',
          task: 'Создай файл plan.txt с текстом Выучить cmd.',
          hint: 'echo Выучить cmd > plan.txt',
          check: fileHas(`${D}\\plan.txt`, /выучить cmd/i)
        },
        {
          text: '`type` выводит содержимое текстового файла на экран.',
          task: 'Посмотри, что записалось в plan.txt.',
          hint: 'type plan.txt',
          check: ranWith('type', /plan/i)
        },
        {
          text: 'Важно: `>` **перезаписывает** файл целиком. Чтобы дописать строку в конец, нужны две стрелки: `>>`.',
          task: 'Допиши в plan.txt вторую строку: Стать профи.',
          hint: 'echo Стать профи >> plan.txt',
          check: all(fileHas(`${D}\\plan.txt`, /выучить cmd/i), fileHas(`${D}\\plan.txt`, /стать профи/i)),
          done: 'Две строки на месте. Запомни: одна стрелка стирает, две дописывают.'
        },
        {
          text: 'Проверим разницу на практике.',
          task: 'Запиши в plan.txt строку Начать заново одной стрелкой и посмотри результат через type.',
          hint: 'echo Начать заново > plan.txt, затем type plan.txt',
          check: all(fileHas(`${D}\\plan.txt`, /начать заново/i), c => !/стать профи/i.test((c.shell.fs.get(`${D}\\plan.txt`) as { content: string }).content), ran('type')),
          done: 'Старые строки исчезли. Вот почему с > нужно быть внимательным.'
        }
      ]
    },
    {
      id: 'w2-l3',
      title: 'Копировать и переименовать',
      teaches: ['copy', 'ren'],
      setup: { cwd: `${HOME}\\Documents` },
      steps: [
        {
          text: '`copy` копирует файл: сначала что копируем, потом куда. `copy notes.txt notes_copy.txt` сделает копию рядом с другим именем.',
          task: 'Сделай копию notes.txt с именем notes_backup.txt.',
          hint: 'copy notes.txt notes_backup.txt',
          check: isFile(`${HOME}\\Documents\\notes_backup.txt`)
        },
        {
          text: 'Если вторым параметром указать папку, файл скопируется туда с тем же именем.',
          task: 'Скопируй notes.txt в папку Работа.',
          hint: 'copy notes.txt Работа',
          check: isFile(`${HOME}\\Documents\\Работа\\notes.txt`)
        },
        {
          text: '`ren` переименовывает файл или папку. Новое имя пишется без пути, только имя.',
          task: 'Переименуй notes_backup.txt в archive.txt.',
          hint: 'ren notes_backup.txt archive.txt',
          check: all(isFile(`${HOME}\\Documents\\archive.txt`), missing(`${HOME}\\Documents\\notes_backup.txt`))
        },
        {
          text: 'Если скопировать файл туда, где уже есть файл с таким именем, cmd спросит: заменить? `Y` да, `N` нет, `A` заменить все. Ключ `/y` отвечает "да" заранее.',
          task: 'Скопируй notes.txt в папку Работа еще раз и согласись на замену.',
          hint: 'copy notes.txt Работа, затем Y',
          check: c => c.last.some(x => x.name === '<answer>') && /скопировано/i.test(c.result.lines.map(l => l.text).join(' ')),
          done: 'Теперь ты знаешь, откуда берутся такие вопросы.'
        }
      ]
    },
    {
      id: 'w2-l4',
      title: 'Переезд и уборка',
      teaches: ['move', 'del'],
      setup: { cwd: `${HOME}\\Downloads` },
      steps: [
        {
          text: '`move` перемещает файл в другую папку. Как copy, только исходник исчезает.',
          task: 'Создай в Downloads папку Программы и перемести туда setup.exe.',
          hint: 'md Программы, потом move setup.exe Программы',
          check: all(isFile(`${HOME}\\Downloads\\Программы\\setup.exe`), missing(`${HOME}\\Downloads\\setup.exe`))
        },
        {
          text: '`del` удаляет файлы. Как и rd, без корзины.',
          task: 'Удали readme.txt.',
          hint: 'del readme.txt',
          check: missing(`${HOME}\\Downloads\\readme.txt`)
        },
        {
          text: 'Интересный факт: move умеет и переименовывать папки, а ren тоже. Но move может еще и перенести папку целиком в другое место.',
          task: 'Перемести папку Программы на рабочий стол.',
          hint: 'move Программы ..\\Desktop',
          check: all(isDir(`${HOME}\\Desktop\\Программы`), missing(`${HOME}\\Downloads\\Программы`))
        }
      ]
    },
    {
      id: 'w2-l5',
      title: 'Звездочки и вопросы',
      teaches: ['*', '?'],
      setup: {
        cwd: P,
        files: {
          'Users\\user\\Documents\\Проект\\main.c': 'int main() { return 0; }',
          'Users\\user\\Documents\\Проект\\utils.c': '',
          'Users\\user\\Documents\\Проект\\utils.h': '',
          'Users\\user\\Documents\\Проект\\build.log': 'ok',
          'Users\\user\\Documents\\Проект\\test1.tmp': '',
          'Users\\user\\Documents\\Проект\\test2.tmp': '',
          'Users\\user\\Documents\\Проект\\test10.tmp': ''
        }
      },
      steps: [
        {
          text: 'Иногда нужно работать с кучей файлов сразу. Для этого есть **подстановочные знаки**:\n\n`*` значит "любые символы, сколько угодно".\n`?` значит "ровно один любой символ".\n\n`*.txt` все файлы с расширением txt. `photo_0?.jpg` подойдет для photo_01.jpg, но не для photo_10.jpg.'
        },
        {
          text: 'Начнем с просмотра.',
          task: 'Выведи только файлы с расширением .c',
          hint: 'dir *.c',
          check: ranWith('dir', /\*\.c\b/i)
        },
        {
          text: 'Вопросительный знак строже звездочки.',
          task: 'Выведи test1.tmp и test2.tmp, но не test10.tmp, одной командой dir.',
          hint: 'dir test?.tmp',
          check: ranWith('dir', /test\?\.tmp/i)
        },
        {
          text: 'Те же знаки работают в copy, move, del и ren.',
          task: 'Удали все .tmp файлы одной командой.',
          hint: 'del *.tmp',
          check: c => filesIn(P, c).every(n => !/\.tmp$/i.test(n)),
          done: 'Три файла одним махом.'
        },
        {
          text: 'А `ren *.c *.cpp` поменяет расширение у всех файлов .c сразу.',
          task: 'Поменяй расширение .log на .txt у всех логов.',
          hint: 'ren *.log *.txt',
          check: isFile(`${P}\\build.txt`),
          done: 'Мир файлов пройден! Впереди испытание.'
        }
      ]
    }
  ],
  missions: [
    {
      id: 'w2-m1',
      title: 'Разбор загрузок',
      story: 'В Downloads бардак. Создай там папку Фото и перенеси в нее все картинки .jpg.',
      setup: { cwd: `${HOME}\\Downloads` },
      check: all(isFile(`${HOME}\\Downloads\\Фото\\photo_01.jpg`), isFile(`${HOME}\\Downloads\\Фото\\photo_02.jpg`), missing(`${HOME}\\Downloads\\photo_01.jpg`), missing(`${HOME}\\Downloads\\photo_02.jpg`)),
      hints: ['Две команды: создать и переместить.', 'Звездочка поможет взять все jpg сразу.', 'md Фото\nmove *.jpg Фото'],
      par: 2,
      solution: 'md Фото\nmove *.jpg Фото'
    },
    {
      id: 'w2-m2',
      title: 'Список покупок',
      story: 'Создай на рабочем столе файл покупки.txt из трех строк: хлеб, сыр, кофе. Каждый продукт на своей строке.',
      setup: { cwd: D },
      check: c => {
        const n = c.shell.fs.get(`${D}\\покупки.txt`)
        if (n?.type !== 'file') return false
        const lines = n.content.split(/\r?\n/).map(l => l.trim().toLowerCase()).filter(Boolean)
        return lines.length === 3 && lines[0] === 'хлеб' && lines[1] === 'сыр' && lines[2] === 'кофе'
      },
      hints: ['Первая строка создает файл, остальные дописывают.', 'Одна стрелка, потом две.', 'echo хлеб> покупки.txt\necho сыр>> покупки.txt\necho кофе>> покупки.txt'],
      par: 3,
      solution: 'echo хлеб> покупки.txt\necho сыр>> покупки.txt\necho кофе>> покупки.txt'
    },
    {
      id: 'w2-m3',
      title: 'Страховка',
      story: 'Перед правками сделай резервную копию: в Documents создай папку backup и скопируй туда все .txt файлы из Documents.',
      setup: {
        cwd: `${HOME}\\Documents`,
        files: { 'Users\\user\\Documents\\идеи.txt': 'Сделать игру\r\n', 'Users\\user\\Documents\\пароли.txt': 'шутка, тут ничего нет\r\n' }
      },
      check: c => ['notes.txt', 'идеи.txt', 'пароли.txt'].every(f => c.shell.fs.isFile(`${HOME}\\Documents\\backup\\${f}`)),
      hints: ['Сначала папка.', 'copy понимает звездочку.', 'md backup\ncopy *.txt backup'],
      par: 2,
      solution: 'md backup\ncopy *.txt backup'
    },
    {
      id: 'w2-m4',
      title: 'Генеральная уборка',
      story: 'В папке Проект скопился мусор. Удали все временные файлы .tmp и .log, а потом переименуй main.c в app.c. Исходники utils.c и utils.h должны остаться целыми.',
      setup: {
        cwd: P,
        files: {
          'Users\\user\\Documents\\Проект\\main.c': 'int main() { return 0; }',
          'Users\\user\\Documents\\Проект\\utils.c': '',
          'Users\\user\\Documents\\Проект\\utils.h': '',
          'Users\\user\\Documents\\Проект\\build.log': 'ok',
          'Users\\user\\Documents\\Проект\\debug.log': 'ok',
          'Users\\user\\Documents\\Проект\\a.tmp': '',
          'Users\\user\\Documents\\Проект\\b.tmp': ''
        }
      },
      check: c => {
        const names = filesIn(P, c).map(n => n.toLowerCase()).sort()
        return names.join(',') === 'app.c,utils.c,utils.h'
      },
      hints: ['Три команды: два удаления и переименование. Или две, если del получит два шаблона.', 'del умеет принимать несколько шаблонов через пробел.', 'del *.tmp *.log\nren main.c app.c'],
      par: 2,
      solution: 'del *.tmp *.log\nren main.c app.c'
    },
    {
      id: 'w2-m5',
      title: 'Без следа',
      story: 'На рабочем столе лежит папка Черновики с файлами внутри. Удали ее целиком одной командой и так, чтобы cmd ничего не спрашивал.',
      setup: {
        cwd: D,
        files: { 'Users\\user\\Desktop\\Черновики\\1.txt': 'a', 'Users\\user\\Desktop\\Черновики\\2.txt': 'b', 'Users\\user\\Desktop\\Черновики\\старое\\3.txt': 'c' }
      },
      check: all(missing(`${D}\\Черновики`), c => !c.all.some(x => x.name === '<answer>')),
      hints: ['rd с ключом для содержимого.', 'И еще один ключ, чтобы не спрашивал.', 'rd /s /q Черновики'],
      par: 1,
      solution: 'rd /s /q Черновики'
    }
  ]
}

