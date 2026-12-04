// Command cards: which world a command belongs to, a ready example and a short tip.
// Used by the collection and by printable cheat sheets.

export interface CommandCard {
  name: string
  world: string
  examples: [string, string][] // [command, what it does]
  tip?: string
}

export const CARDS: CommandCard[] = [
  { name: 'ver', world: 'w1', examples: [['ver', 'версия Windows']] },
  { name: 'echo', world: 'w1', examples: [['echo Привет', 'вывести текст'], ['echo.', 'пустая строка']], tip: 'Спецсимволы > < | & выводятся через ^: echo 5 ^> 3' },
  { name: 'cls', world: 'w1', examples: [['cls', 'очистить экран']] },
  { name: 'cd', world: 'w1', examples: [['cd', 'где я'], ['cd Documents', 'зайти в папку'], ['cd ..', 'на уровень выше'], ['cd \\', 'в корень диска'], ['cd /d D:\\Игры', 'сменить диск и папку']], tip: 'Tab дописывает имя папки' },
  { name: 'dir', world: 'w1', examples: [['dir', 'содержимое папки'], ['dir /b', 'только имена'], ['dir /a', 'со скрытыми'], ['dir /s *.txt', 'поиск во вложенных'], ['dir /o:-s', 'по размеру, крупные сверху']] },
  { name: 'help', world: 'w1', examples: [['help', 'список команд'], ['dir /?', 'справка по команде']] },
  { name: 'md', world: 'w2', examples: [['md Фото', 'создать папку'], ['md a\\b\\c', 'цепочку папок'], ['md one two', 'несколько сразу']] },
  { name: 'rd', world: 'w2', examples: [['rd Пустая', 'удалить пустую папку'], ['rd /s /q Мусор', 'со всем содержимым, без вопроса']], tip: 'Удаляет мимо корзины' },
  { name: 'type', world: 'w2', examples: [['type notes.txt', 'показать текст файла']] },
  { name: 'copy', world: 'w2', examples: [['copy a.txt b.txt', 'копия с новым именем'], ['copy *.jpg Фото', 'все jpg в папку'], ['copy /y a.txt Архив', 'заменить без вопроса']] },
  { name: 'ren', world: 'w2', examples: [['ren old.txt new.txt', 'переименовать'], ['ren *.jpg *.png', 'сменить расширение у всех']], tip: 'Второе имя без пути' },
  { name: 'move', world: 'w2', examples: [['move a.txt Архив', 'перенести файл'], ['move Старое Новое', 'переименовать папку']] },
  { name: 'del', world: 'w2', examples: [['del a.txt', 'удалить файл'], ['del *.tmp', 'по шаблону'], ['del /s /q *.tmp', 'во всех подпапках, без вопросов']], tip: 'Папки удаляет rd, а не del' },
  { name: 'tree', world: 'w2', examples: [['tree', 'дерево папок'], ['tree /f', 'вместе с файлами']] },
  { name: 'attrib', world: 'w2', examples: [['attrib', 'атрибуты файлов'], ['attrib +h a.txt', 'скрыть'], ['attrib -h *.*', 'показать все скрытые'], ['attrib +r a.txt', 'только для чтения']] },
  { name: 'xcopy', world: 'w2', examples: [['xcopy Docs Backup /e /i', 'папку со всеми вложенными']] },
  { name: 'find', world: 'w3', examples: [['find "ERROR" log.txt', 'строки с текстом'], ['find /i "error" log.txt', 'без учета регистра'], ['find /c "INFO" log.txt', 'посчитать строки'], ['tasklist | find "chrome"', 'фильтр вывода']], tip: 'Текст поиска всегда в кавычках' },
  { name: 'findstr', world: 'w3', examples: [['findstr "кот пес" a.txt', 'любое из слов'], ['findstr /n /i "ошибка" *.log', 'с номерами строк']] },
  { name: 'sort', world: 'w3', examples: [['sort names.txt', 'по алфавиту'], ['sort /r names.txt', 'в обратном порядке']] },
  { name: 'more', world: 'w3', examples: [['type big.txt | more', 'постранично']] },
  { name: 'set', world: 'w4', examples: [['set name=Аня', 'задать переменную'], ['echo %name%', 'подставить значение'], ['set /a x=2+3*4', 'посчитать'], ['set /p a=Вопрос? ', 'спросить у пользователя'], ['set name=', 'удалить']] },
  { name: 'if', world: 'w4', examples: [['if exist a.txt echo есть', 'есть ли файл'], ['if "%a%"=="1" echo один', 'сравнить строки'], ['if %n% GTR 10 echo много', 'сравнить числа'], ['if errorlevel 1 echo ошибка', 'код возврата'], ['if exist a (echo да) else (echo нет)', 'две ветки']] },
  { name: 'for', world: 'w4', examples: [['for %i in (*.txt) do @echo %i', 'по файлам'], ['for /l %i in (1,1,5) do @echo %i', 'по числам'], ['for /d %d in (*) do @echo %d', 'по папкам'], ['for /f "tokens=1,2 delims=," %a in (t.csv) do @echo %a', 'разбор строк']], tip: 'В bat-файле %%i вместо %i' },
  { name: 'goto', world: 'w4', examples: [['goto menu', 'перейти к метке :menu'], ['goto :eof', 'завершить скрипт']] },
  { name: 'call', world: 'w4', examples: [['call other.bat', 'запустить другой скрипт и вернуться']] },
  { name: 'pause', world: 'w4', examples: [['pause', 'ждать нажатия клавиши']] },
  { name: 'rem', world: 'w4', examples: [['rem комментарий', 'строка-пояснение'], [':: комментарий', 'то же короче']] },
  { name: 'notepad', world: 'w4', examples: [['notepad run.bat', 'открыть файл в Блокноте']] },
  { name: 'exit', world: 'w4', examples: [['exit', 'закрыть cmd'], ['exit /b 1', 'выйти из скрипта с кодом 1']] },
  { name: 'timeout', world: 'w4', examples: [['timeout /t 5', 'пауза 5 секунд']] },
  { name: 'ipconfig', world: 'w5', examples: [['ipconfig', 'IP-адрес и шлюз'], ['ipconfig /all', 'подробно, с MAC-адресом'], ['ipconfig /flushdns', 'очистить кэш DNS'], ['ipconfig /release', 'отпустить адрес'], ['ipconfig /renew', 'получить адрес заново']] },
  { name: 'ping', world: 'w5', examples: [['ping google.com', 'есть ли связь'], ['ping -n 10 8.8.8.8', '10 запросов']] },
  { name: 'tasklist', world: 'w6', examples: [['tasklist', 'запущенные процессы'], ['tasklist | find "chrome"', 'найти процесс']] },
  { name: 'taskkill', world: 'w6', examples: [['taskkill /im notepad.exe', 'закрыть по имени'], ['taskkill /f /pid 4120', 'принудительно по номеру']] },
  { name: 'whoami', world: 'w6', examples: [['whoami', 'текущий пользователь']] },
  { name: 'hostname', world: 'w6', examples: [['hostname', 'имя компьютера']] },
  { name: 'start', world: 'w6', examples: [['start notepad', 'запустить программу'], ['start .', 'открыть папку в проводнике']] },
  { name: 'date', world: 'w6', examples: [['date /t', 'сегодняшняя дата']] },
  { name: 'time', world: 'w6', examples: [['time /t', 'текущее время']] },
  { name: 'title', world: 'w6', examples: [['title Мой скрипт', 'заголовок окна']] },
  { name: 'color', world: 'w6', examples: [['color 0a', 'зеленый текст на черном'], ['color', 'вернуть цвета']] },
  { name: 'prompt', world: 'w6', examples: [['prompt $T$G', 'время в приглашении'], ['prompt', 'вернуть как было']] },
  { name: 'vol', world: 'w6', examples: [['vol', 'метка и номер тома']] },
  { name: 'where', world: 'w6', examples: [['where notepad', 'где лежит программа']] },
  { name: 'pushd', world: 'w6', examples: [['pushd C:\\Windows', 'запомнить место и перейти']] },
  { name: 'popd', world: 'w6', examples: [['popd', 'вернуться к запомненному']] },
  { name: 'doskey', world: 'w6', examples: [['doskey /history', 'история команд']] },
  { name: 'path', world: 'w6', examples: [['path', 'где cmd ищет программы']] }
]

/** Syntax that is not a command but belongs on a cheat sheet. */
export const SYNTAX: Record<string, [string, string][]> = {
  w1: [['Tab', 'дописать имя файла или папки'], ['Стрелка вверх', 'прошлая команда'], ['Esc', 'стереть набранную строку'], ['"C:\\Program Files"', 'путь с пробелами в кавычках']],
  w2: [['*', 'любые символы: *.txt'], ['?', 'ровно один символ: photo_0?.jpg'], ['.', 'текущая папка'], ['..', 'папка выше']],
  w3: [['>', 'вывод в файл (перезапись)'], ['>>', 'дописать в конец файла'], ['2> nul', 'спрятать ошибки'], ['|', 'передать вывод другой команде'], ['&', 'выполнить по очереди'], ['&&', 'дальше, если успешно'], ['||', 'дальше, если ошибка']],
  w4: [['%name%', 'значение переменной'], ['%1 %2 %*', 'параметры скрипта'], ['%%i', 'переменная цикла в bat-файле'], ['%~nf %~xf', 'имя и расширение'], [':метка', 'место для goto'], ['@echo off', 'не показывать команды'], ['%ERRORLEVEL%', 'код последней команды'], ['%DATE% %TIME% %RANDOM%', 'дата, время, случайное число']]
}
