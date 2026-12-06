// Short one-step exercises for the daily task, repetition and speed mode.
import type { Check, Setup } from './types'
import { PRO_DRILLS } from './drills-pro'
import { HOME, ran, ranWith, cwdIs, isDir, isFile, missing, fileHas, outputHas, all, any, lineMatches } from './checks'

export interface Drill {
  id: string
  /** Main command trained; drills are offered for commands the player has already used. */
  cmd: string
  task: string
  setup?: Setup
  check: Check
  answer: string
  /** For players who finished everything: mixes several commands. */
  hard?: boolean
}

const DL = `${HOME}\\Downloads`
const DOC = `${HOME}\\Documents`
const LOG = {
  'Users\\user\\Documents\\log.txt': '10:00 INFO старт\r\n10:01 ERROR диск\r\n10:02 INFO готово\r\n10:03 ERROR сеть\r\n'
}

const BASE_DRILLS: Drill[] = [
  { id: 'd-ver', cmd: 'ver', task: 'Узнай версию Windows.', check: ran('ver'), answer: 'ver' },
  { id: 'd-dir-b', cmd: 'dir', task: 'Покажи только имена файлов из Downloads, без заголовков.', check: all(ranWith('dir', /\/b/i), outputHas(/photo_01/)), answer: 'dir /b Downloads' },
  { id: 'd-dir-a', cmd: 'dir', task: 'Покажи содержимое домашней папки вместе со скрытыми папками.', check: all(ranWith('dir', /\/a/i), outputHas(/AppData/)), answer: 'dir /a' },
  { id: 'd-dir-w', cmd: 'dir', setup: { cwd: DL }, task: 'Выведи только файлы photo_01.jpg и photo_02.jpg одним шаблоном.', check: all(ranWith('dir', /\?|\*/), outputHas(/photo_02/), c => !c.result.lines.some(l => /setup\.exe/.test(l.text))), answer: 'dir photo_0?.jpg' },
  { id: 'd-cd', cmd: 'cd', task: 'Перейди в папку Работа внутри Documents.', check: cwdIs(`${DOC}\\Работа`), answer: 'cd Documents\\Работа' },
  { id: 'd-cd-root', cmd: 'cd', setup: { cwd: 'C:\\Windows\\System32' }, task: 'Одной командой перейди в корень диска.', check: cwdIs('C:\\'), answer: 'cd \\' },
  { id: 'd-cd-up', cmd: 'cd', setup: { cwd: `${DOC}\\Работа` }, task: 'Поднимись на два уровня вверх одной командой.', check: cwdIs(HOME), answer: 'cd ..\\..' },
  { id: 'd-md', cmd: 'md', task: 'Создай папку Проекты, а в ней папку 2027, одной командой.', check: isDir(`${HOME}\\Проекты\\2027`), answer: 'md Проекты\\2027' },
  { id: 'd-rd', cmd: 'rd', setup: { files: { 'Users\\user\\Старое\\': null } }, task: 'Удали пустую папку Старое.', check: missing(`${HOME}\\Старое`), answer: 'rd Старое' },
  { id: 'd-rd-s', cmd: 'rd', setup: { files: { 'Users\\user\\Мусор\\a.txt': 'a', 'Users\\user\\Мусор\\b\\c.txt': 'c' } }, task: 'Удали папку Мусор со всем содержимым и без вопросов.', check: all(missing(`${HOME}\\Мусор`), c => !c.all.some(x => x.name === '<answer>')), answer: 'rd /s /q Мусор' },
  { id: 'd-echo', cmd: 'echo', task: 'Создай файл todo.txt со строкой Купить хлеб.', check: fileHas(`${HOME}\\todo.txt`, /купить хлеб/i), answer: 'echo Купить хлеб> todo.txt' },
  { id: 'd-echo-app', cmd: 'echo', setup: { files: { 'Users\\user\\todo.txt': 'Купить хлеб\r\n' } }, task: 'Допиши в todo.txt строку Позвонить маме, не стирая первую.', check: all(fileHas(`${HOME}\\todo.txt`, /купить хлеб/i), fileHas(`${HOME}\\todo.txt`, /позвонить маме/i)), answer: 'echo Позвонить маме>> todo.txt' },
  { id: 'd-type', cmd: 'type', setup: { cwd: DOC }, task: 'Выведи на экран содержимое notes.txt.', check: all(ran('type'), outputHas(/практика/i)), answer: 'type notes.txt' },
  { id: 'd-copy', cmd: 'copy', setup: { cwd: DL }, task: 'Скопируй readme.txt в папку Documents.', check: isFile(`${DOC}\\readme.txt`), answer: 'copy readme.txt ..\\Documents' },
  { id: 'd-copy-w', cmd: 'copy', setup: { cwd: DL, files: { 'Users\\user\\Downloads\\фото\\': null } }, task: 'Скопируй все jpg в папку фото одной командой.', check: all(isFile(`${DL}\\фото\\photo_01.jpg`), isFile(`${DL}\\фото\\photo_02.jpg`)), answer: 'copy *.jpg фото' },
  { id: 'd-ren', cmd: 'ren', setup: { cwd: DL }, task: 'Переименуй photo_01.jpg в море.jpg.', check: isFile(`${DL}\\море.jpg`), answer: 'ren photo_01.jpg море.jpg' },
  { id: 'd-ren-w', cmd: 'ren', setup: { cwd: DL }, task: 'Смени расширение у всех jpg на png одной командой.', check: all(isFile(`${DL}\\photo_01.png`), isFile(`${DL}\\photo_02.png`)), answer: 'ren *.jpg *.png' },
  { id: 'd-move', cmd: 'move', setup: { cwd: DL }, task: 'Перемести setup.exe на рабочий стол.', check: all(isFile(`${HOME}\\Desktop\\setup.exe`), missing(`${DL}\\setup.exe`)), answer: 'move setup.exe ..\\Desktop' },
  { id: 'd-del', cmd: 'del', setup: { cwd: DL }, task: 'Удали все jpg-файлы одной командой.', check: all(missing(`${DL}\\photo_01.jpg`), missing(`${DL}\\photo_02.jpg`)), answer: 'del *.jpg' },
  { id: 'd-tree', cmd: 'tree', task: 'Покажи дерево папки Documents вместе с файлами.', check: all(ranWith('tree', /\/f/i), outputHas(/notes\.txt/)), answer: 'tree Documents /f' },
  { id: 'd-attrib', cmd: 'attrib', setup: { cwd: DOC }, task: 'Сделай файл notes.txt скрытым.', check: c => !!c.shell.fs.get(`${DOC}\\notes.txt`)?.attrs?.hidden, answer: 'attrib +h notes.txt' },
  { id: 'd-xcopy', cmd: 'xcopy', task: 'Скопируй папку Documents со всеми вложенными папками в новую папку backup.', check: all(isFile(`${HOME}\\backup\\notes.txt`), isDir(`${HOME}\\backup\\Работа`)), answer: 'xcopy Documents backup /e /i' },
  { id: 'd-find', cmd: 'find', setup: { cwd: DOC, files: LOG }, task: 'Выведи строки log.txt, в которых есть ERROR.', check: all(ran('find'), outputHas(/ERROR сеть/)), answer: 'find "ERROR" log.txt' },
  { id: 'd-find-c', cmd: 'find', setup: { cwd: DOC, files: LOG }, task: 'Посчитай, сколько в log.txt строк с INFO.', check: all(ranWith('find', /\/c/i), outputHas(/: 2$|^2$/)), answer: 'find /c "INFO" log.txt' },
  { id: 'd-pipe', cmd: 'find', task: 'Через tasklist и конвейер покажи только процессы chrome.', check: all(c => c.last.some(x => x.name === 'tasklist') && c.last.some(x => x.name === 'find'), outputHas(/chrome/)), answer: 'tasklist | find "chrome"' },
  { id: 'd-sort', cmd: 'sort', setup: { cwd: DOC, files: { 'Users\\user\\Documents\\имена.txt': 'Олег\r\nАнна\r\nБорис\r\n' } }, task: 'Выведи имена из имена.txt по алфавиту.', check: all(ran('sort'), c => c.result.lines[0]?.text === 'Анна'), answer: 'sort имена.txt' },
  { id: 'd-redir', cmd: 'dir', setup: { cwd: DOC }, task: 'Сохрани список файлов текущей папки в файл list.txt.', check: fileHas(`${DOC}\\list.txt`, /Содержимое папки/), answer: 'dir > list.txt' },
  { id: 'd-and', cmd: 'md', task: 'Одной строкой создай папку Учеба и перейди в нее.', check: all(lineMatches(/&&?/), cwdIs(`${HOME}\\Учеба`)), answer: 'md Учеба && cd Учеба' },
  { id: 'd-set', cmd: 'set', task: 'Создай переменную city со значением Берлин.', check: c => c.shell.env.CITY === 'Берлин', answer: 'set city=Берлин' },
  { id: 'd-set-a', cmd: 'set', task: 'Посчитай через set /a, сколько будет 128 умножить на 4.', check: all(ranWith('set', /^\/a/i), outputHas(/^512$/)), answer: 'set /a 128*4' },
  { id: 'd-if', cmd: 'if', setup: { cwd: DOC }, task: 'Одной командой: если есть notes.txt, выведи OK.', check: all(ran('if'), outputHas(/^OK$/)), answer: 'if exist notes.txt echo OK' },
  { id: 'd-if-else', cmd: 'if', setup: { cwd: DOC }, task: 'Если есть файл plan.txt, выведи да, иначе нет. Одной командой.', check: all(lineMatches(/else/i), outputHas(/^нет$/)), answer: 'if exist plan.txt (echo да) else (echo нет)' },
  { id: 'd-for-l', cmd: 'for', task: 'Выведи числа от 1 до 5 через цикл.', check: all(ranWith('for', /\/l/i), outputHas(/^5$/)), answer: 'for /l %i in (1,1,5) do @echo %i' },
  { id: 'd-for', cmd: 'for', setup: { cwd: DL }, task: 'Через for выведи имена jpg-файлов без расширения.', check: all(ran('for'), outputHas(/^photo_01$/)), answer: 'for %f in (*.jpg) do @echo %~nf' },
  { id: 'd-ipconfig', cmd: 'ipconfig', task: 'Узнай IPv4-адрес своего компьютера.', check: all(ran('ipconfig'), outputHas(/IPv4/)), answer: 'ipconfig' },
  { id: 'd-ping', cmd: 'ping', task: 'Проверь связь с ya.ru, отправив ровно 2 запроса.', check: all(ranWith('ping', /-n\s*2/i), outputHas(/отправлено = 2/)), answer: 'ping -n 2 ya.ru' },
  { id: 'd-taskkill', cmd: 'taskkill', task: 'Заверши программу Блокнот (notepad.exe).', check: c => !c.shell.processes.some(p => p.name === 'notepad.exe'), answer: 'taskkill /im notepad.exe' },
  { id: 'd-help', cmd: 'help', task: 'Открой справку по команде copy.', check: any(ranWith('copy', /^\/\?$/), ranWith('help', /^copy$/i)), answer: 'copy /?' },
  { id: 'd-whoami', cmd: 'whoami', task: 'Узнай, под каким пользователем ты работаешь.', check: all(ran('whoami'), outputHas(/\\user$/)), answer: 'whoami' }
]

export const DRILLS: Drill[] = [...BASE_DRILLS, ...PRO_DRILLS]
