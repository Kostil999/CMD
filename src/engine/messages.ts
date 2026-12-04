// System messages as Russian Windows prints them. Kept separate so other OS languages can be added.

export const msg = {
  notRecognized: (name: string) =>
    `"${name}" не является внутренней или внешней\nкомандой, исполняемой программой или пакетным файлом.`,
  pathNotFound: 'Системе не удается найти указанный путь.',
  fileNotFound: 'Не удается найти указанный файл.',
  fileNotFoundNamed: (p: string) => `Не удается найти ${p}`,
  fileNotFoundPlain: 'Файл не найден',
  badName: 'Синтаксическая ошибка в имени файла, имени папки или метке тома.',
  syntax: 'Ошибка в синтаксисе команды.',
  unexpected: (t: string) => `Непредвиденное появление: ${t}.`,
  exists: (p: string) => `Подпапка или файл ${p} уже существует.`,
  dupOrNotFound: 'Найден повторяющийся файл, или файл не найден.',
  notEmpty: 'Папка не пуста.',
  accessDenied: 'Отказано в доступе.',
  invalidSwitch: (s: string) => `Недопустимый ключ - "${s}".`,
  invalidParam: (s: string) => `Недопустимый параметр - ${s}`,
  noDrive: 'Системе не удается найти указанный диск.',
  copied: (n: number) => `Скопировано файлов:${String(n).padStart(9, ' ')}.`,
  moved: (n: number) => `Перемещено файлов:${String(n).padStart(9, ' ')}.`,
  overwrite: (p: string) => `Заменить ${p} [Yes (да)/No (нет)/All (все)]:`,
  sameFile: 'Файл не может быть скопирован сам в себя.',
  echoOn: 'Режим вывода команд на экран (ECHO) включен.',
  echoOff: 'Режим вывода команд на экран (ECHO) отключен.',
  envNotDefined: (n: string) => `Переменная среды ${n} не определена`,
  missingOperand: 'Отсутствует операнд.',
  divideByZero: 'Деление на нуль.',
  dirStackEmpty: '',
  needParam: 'Требуемый параметр отсутствует.',
  findNoFile: (p: string) => `Файл не найден - ${p.toUpperCase()}`,
  areYouSure: (p: string) => `${p}\\*, Вы уверены [Y(да)/N(нет)]?`,
  processNotFound: (n: string) => `ОШИБКА: процесс "${n}" не найден.`,
  processKilled: (n: string, pid: number) => `УСПЕШНО: процесс "${n}", с идентификатором ${pid}, был завершен.`,
  pingUnknownHost: (h: string) =>
    `При проверке связи не удалось обнаружить узел ${h}.\nПроверьте имя узла и повторите попытку.`
}
