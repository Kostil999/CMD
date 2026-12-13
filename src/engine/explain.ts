// Plain-language explanations of cmd errors for learners. Pure TS.
import type { Shell } from './shell'
import { t } from '../i18n'

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
    {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      // swapped neighbours ("dri" for "dir") count as one typo
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  return d[a.length][b.length]
}

/** Keyboard layout mix-up: "вшк" typed instead of "dir". */
const RU = 'йцукенгшщзхъфывапролджэячсмитьбю'
const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,."
function fromRussianLayout(s: string): string {
  return [...s.toLowerCase()].map(c => { const i = RU.indexOf(c); return i >= 0 ? EN[i] : c }).join('')
}

export function suggestCommand(shell: Shell, typed: string): string | null {
  const t = typed.toLowerCase()
  const names = shell.commands().flatMap(c => c.names)
  const layout = fromRussianLayout(t)
  if (layout !== t && names.includes(layout)) return layout
  let best: string | null = null
  let bestD = 3
  for (const n of names) {
    const d = distance(t, n)
    if (d < bestD || (d === bestD && best && n.length < best.length)) { bestD = d; best = n }
  }
  return bestD <= (t.length <= 3 ? 1 : 2) ? best : null
}

/** Explanation for an error line, or null when there is nothing useful to add. */
export function explainError(shell: Shell, commandName: string, error: string): string | null {
  const e = error.trim()
  const cmd = commandName.toLowerCase()
  const nr = /^"(.+)" не является внутренней или внешней/.exec(e)
  if (nr) {
    const typed = nr[1]
    const s = suggestCommand(shell, typed)
    if (/[а-яё]/i.test(typed) && s) return t('Похоже, включена русская раскладка. Ты набрал "{0}", а имел в виду {1}.', typed, s)
    if (s) return t('Такой команды нет. Возможно, ты имел в виду {0}?', s)
    if (/\.(txt|docx|jpg|png)$/i.test(typed)) return t('Это имя файла, а не команда. Чтобы посмотреть текстовый файл, используй type имя_файла.')
    return t('Cmd не знает такой команды и не нашел программу с таким именем. Список команд: help.')
  }
  if (/^Системе не удается найти указанный путь/.test(e)) {
    return cmd === 'cd' || cmd === 'chdir'
      ? t('Папки с таким именем здесь нет. Посмотри содержимое через dir и дописывай имена клавишей Tab, так не будет опечаток.')
      : t('Одной из папок в этом пути не существует. Проверь путь по частям через dir.')
  }
  if (/^Не удается найти указанный файл|^Не удается найти C:|^Файл не найден|^Не удается найти /.test(e)) {
    return t('Файла с таким именем нет в этой папке. Проверь имя и расширение: dir покажет, что тут лежит.')
  }
  if (/^Папка не пуста/.test(e)) return t('rd удаляет только пустые папки. Чтобы удалить папку вместе со всем содержимым, добавь ключ /s.')
  if (/^Подпапка или файл .* уже существует/.test(e)) return t('Такая папка или файл уже есть. Выбери другое имя или работай с существующей.')
  const ADMIN = ['sc', 'reg', 'netsh', 'diskpart', 'chkdsk', 'sfc', 'net', 'icacls', 'schtasks', 'netstat']
  if (/права администратора|повышение прав|повышенными привилегиями|Системная ошибка 5|ошибка: 5:|^ОШИБКА: Отказано в доступе/.test(e) || (/Отказано в доступе/.test(e) && ADMIN.includes(cmd) && !shell.sys.admin)) {
    return t('Команде нужны права администратора. В Windows: правой кнопкой по Командной строке, Запуск от имени администратора. В тренажёре: runas /user:Администратор cmd')
  }
  if (/1058|отключена или все связанные/.test(e)) return t('Служба отключена. Сначала включи ее: sc config имя start= demand (после start= пробел), потом запускай.')
  if (/1060|служба не установлена|Недопустимое имя службы/i.test(e)) return t('Такой службы нет. Точные имена служб покажет sc query или net start.')
  if (/Could not resolve host/.test(e)) return t('curl не нашел сайт: опечатка в адресе или нет интернета. Проверь связь через ping.')
  if (/Не удается разрешить системное имя/.test(e)) return t('Имя сайта не найдено. Проверь написание и связь с сетью.')
  if (/Non-existent domain/.test(e)) return t('DNS не знает такого имени. nslookup смотрит только в DNS, файл hosts для него не важен.')
  if (/1116/.test(e)) return t('Отменять нечего: выключение не было запланировано.')
  if (/Нет выбранного диска/.test(e)) return t('Сначала выбери диск: list disk, потом select disk номер.')
  if (/Очистка не разрешена/.test(e)) return t('Это системный диск с Windows, его стирать нельзя. Проверь номер через list disk: флешка обычно диск 1.')
  if (/Процесс не отвечает/.test(e)) return t('Программа зависла и не реагирует на просьбу закрыться. Добавь ключ /f: taskkill /f /im имя.exe')
  if (/^Отказано в доступе/.test(e)) {
    if (cmd === 'del' || cmd === 'erase') return t('del не удаляет папки и файлы только для чтения. Для папок есть rd, а для файлов только для чтения ключ /f.')
    if (cmd === 'type') return t('type показывает только файлы. Чтобы увидеть содержимое папки, используй dir.')
    return t('Нет доступа: это папка вместо файла, файл только для чтения или системный объект.')
  }
  if (/^Синтаксическая ошибка в имени/.test(e)) return t('В имени есть запрещенный символ. Нельзя использовать \\ / : * ? " < > |.')
  if (/^Ошибка в синтаксисе команды|^Требуемый параметр отсутствует|^Синтаксическая ошибка в команде/.test(e)) {
    return t('Не хватает параметров или они в неправильном порядке. Справка по команде: {0} /?', cmd)
  }
  if (/^Непредвиденное появление/.test(e)) return t('Символ стоит не на своем месте. Если > < | & нужны как обычный текст, поставь перед ними ^, например echo 5 ^> 3.')
  if (/^FIND: неправильный формат параметра/.test(e)) return t('find требует текст для поиска в двойных кавычках: find "слово" файл.txt')
  if (/^Найден повторяющийся файл/.test(e)) return t('Либо файл с новым именем уже есть, либо исходного файла нет. Проверь через dir.')
  if (/^Неверно задано имя папки/.test(e)) return t('Это файл, а не папка. В файл нельзя перейти через cd.')
  if (/^Недопустимый ключ/.test(e)) return t('Такого ключа у команды нет. Все ключи: {0} /?', cmd)
  if (/не удалось обнаружить узел/.test(e)) return t('Такого адреса нет или нет связи с сетью. Проверь имя сайта и подключение через ipconfig.')
  if (/вне пакетного сценария/.test(e)) return t('goto работает только внутри bat-файла, где есть метки.')
  if (/^Не удается найти метку/.test(e)) return t('В скрипте нет такой метки. Метка пишется на отдельной строке с двоеточием: :имя')
  if (/процесс ".*" не найден/.test(e)) return t('Нет запущенного процесса с таким именем. Посмотри точные имена в tasklist.')
  if (/^Отсутствует операнд|^Деление на нуль|^Неверный оператор/.test(e)) return t('Ошибка в выражении set /a: проверь, что между числами есть операторы и нет деления на 0.')
  return null
}
