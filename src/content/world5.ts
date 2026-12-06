import type { World } from './types'
import { hostsEntries } from '../engine'
import { HOME, ran, ranWith, outputHas, all, isFile, fileHas, ranBatch, runScript } from './checks'

const D = `${HOME}\\Desktop`
const DL = `${HOME}\\Downloads`

/** A ping in this step reached its target. */
const pingOk = (host: RegExp) => (c: { all: { name: string; argsRaw: string; code: number }[] }) =>
  c.all.some(x => x.name === 'ping' && host.test(x.argsRaw) && x.code === 0)

export const world5: World = {
  id: 'w5',
  title: 'Сеть',
  tagline: 'ipconfig, ping, tracert, nslookup, hosts, netstat, curl',
  glyph: 'ping',
  theme: 'neon',
  lessons: [
    {
      id: 'w5-l1',
      title: 'Мой адрес',
      teaches: ['ipconfig', 'ipconfig /all', 'getmac', 'ipconfig /renew'],
      steps: [
        {
          text: 'Каждое устройство в сети имеет **IP-адрес**, как номер квартиры. Дома адреса раздает роутер, и обычно они выглядят так: `192.168.x.x`.\n\nКоманда `ipconfig` показывает адрес твоего компьютера, маску сети и **основной шлюз**: это адрес роутера, через который идет весь интернет.',
          task: 'Узнай IPv4-адрес компьютера и адрес шлюза.',
          hint: 'ipconfig',
          check: all(ran('ipconfig'), outputHas(/IPv4/))
        },
        {
          text: 'Вывод длинный, а нужна одна строка. Помнишь конвейер из мира 3? `|` передает вывод в find.',
          task: 'Выведи только строку с IPv4-адресом.',
          hint: 'ipconfig | find "IPv4"',
          check: all(ran('ipconfig'), ran('find'), outputHas(/IPv4/), c => !c.result.lines.some(l => /Маска/.test(l.text)))
        },
        {
          text: '`ipconfig /all` показывает больше: имя компьютера, DNS-серверы и **физический адрес** (MAC). MAC зашит в сетевую карту и не меняется, по нему роутер узнает устройство.',
          task: 'Найди MAC-адрес своей сетевой карты.',
          hint: 'ipconfig /all',
          check: all(ranWith('ipconfig', /\/all/i), outputHas(/Физический адрес/))
        },
        {
          text: 'Короче всего MAC выводит `getmac`.',
          task: 'Выведи MAC-адрес через getmac.',
          hint: 'getmac',
          check: all(ran('getmac'), outputHas(/3C-7C-3F/)),
          done: 'IP-адрес может меняться, а MAC остается тем же.'
        },
        {
          text: 'Адрес компьютеру выдает роутер. Если сеть глючит или ipconfig показывает, что адреса нет, его просят заново: `ipconfig /renew` получает новый адрес у роутера. Есть и обратная команда `ipconfig /release`: она отпускает текущий адрес, и сеть пропадает, пока не сделаешь /renew.',
          task: 'Запроси у роутера адрес заново.',
          hint: 'ipconfig /renew',
          check: ranWith('ipconfig', /\/renew/i),
          done: 'Это первое лекарство, когда интернет пропал после чужих экспериментов. Дальше проверим связь.'
        }
      ]
    },
    {
      id: 'w5-l2',
      title: 'Есть ли связь',
      teaches: ['ping', 'ping -n'],
      steps: [
        {
          text: '`ping` отправляет узлу короткий пакет и ждет ответ. Если ответ пришел, связь есть, а время в миллисекундах показывает, насколько она быстрая.\n\nПри проблемах с интернетом сначала проверяют роутер: если и он не отвечает, дело в домашней сети.',
          task: 'Проверь связь с роутером по его адресу 192.168.178.1.',
          hint: 'ping 192.168.178.1',
          check: pingOk(/192\.168\.178\.1/)
        },
        {
          text: 'Теперь сайт по имени. Обрати внимание: в первой строке ping покажет и имя, и IP-адрес, в который это имя превратилось.',
          task: 'Проверь связь с google.com.',
          hint: 'ping google.com',
          check: pingOk(/google\.com/)
        },
        {
          text: 'По умолчанию ping отправляет 4 запроса. Ключ `-n` задает другое число.',
          task: 'Отправь на ya.ru ровно 2 запроса.',
          hint: 'ping -n 2 ya.ru',
          check: all(ranWith('ping', /-n\s*2/i), outputHas(/отправлено = 2/))
        },
        {
          text: 'Хитрый прием диагностики: если `ping 8.8.8.8` работает, а `ping google.com` нет, то интернет есть, а сломан **DNS**, служба, которая превращает имена в адреса. 8.8.8.8 это DNS-сервер Google.',
          task: 'Проверь связь с адресом 8.8.8.8.',
          hint: 'ping 8.8.8.8',
          check: pingOk(/8\.8\.8\.8/)
        },
        {
          text: 'Не каждый ответ "Превышен интервал ожидания" означает, что сайт лежит. Некоторые серверы просто не отвечают на ping ради защиты, при этом сайт открывается.',
          task: 'Попробуй ping microsoft.com и посмотри на результат.',
          hint: 'ping microsoft.com',
          check: all(ran('ping', false), outputHas(/Превышен интервал/)),
          done: 'Microsoft закрыл ping, а сайт работает. Вывод: ping проверяет связь, но не работу сайта.'
        }
      ]
    },
    {
      id: 'w5-l3',
      title: 'Маршрут пакета',
      teaches: ['tracert', 'tracert -d', 'tracert -h'],
      steps: [
        {
          text: 'Пакет до сайта идет не напрямую, а через цепочку узлов: твой роутер, провайдер, магистральные узлы. `tracert` показывает каждый **прыжок** и время до него.\n\nЕсли связь рвется, tracert покажет, на каком участке.',
          task: 'Посмотри маршрут до ya.ru.',
          hint: 'tracert ya.ru',
          check: all(ran('tracert'), outputHas(/Трассировка завершена/))
        },
        {
          text: 'Звездочки `*` и "Превышен интервал" в середине маршрута это нормально: многие узлы провайдеров не отвечают на такие запросы, но пакеты пропускают.\n\nКлюч `-d` не ищет имена узлов, и трассировка идет быстрее.',
          task: 'Посмотри маршрут до google.com с ключом -d.',
          hint: 'tracert -d google.com',
          check: all(ranWith('tracert', /-d/i), outputHas(/Трассировка завершена/))
        },
        {
          text: '`-h` ограничивает число прыжков. Например, первые два покажут, доходит ли пакет хотя бы до провайдера.',
          task: 'Проследи только первые 2 прыжка до github.com.',
          hint: 'tracert -h 2 github.com',
          check: all(ranWith('tracert', /-h\s*2/i), c => !c.result.lines.some(l => /^\s*3\s/.test(l.text))),
          done: 'Первый прыжок всегда твой роутер. Если он не отвечает, проблема дома.'
        }
      ]
    },
    {
      id: 'w5-l4',
      title: 'Имена и адреса',
      teaches: ['nslookup', 'hosts', 'ipconfig /displaydns', 'ipconfig /flushdns'],
      steps: [
        {
          text: 'Компьютеры общаются по IP-адресам, а люди пишут имена. Переводом занимается **DNS**. `nslookup` спрашивает DNS напрямую: какой адрес у этого имени?',
          task: 'Узнай IP-адрес github.com.',
          hint: 'nslookup github.com',
          check: all(ran('nslookup'), outputHas(/140\.82\.121\.4/))
        },
        {
          text: 'Вторым параметром можно спросить другой DNS-сервер. Так проверяют, не врет ли домашний.',
          task: 'Спроси адрес ya.ru у DNS-сервера 8.8.8.8.',
          hint: 'nslookup ya.ru 8.8.8.8',
          check: all(ranWith('nslookup', /8\.8\.8\.8/), outputHas(/dns\.google/))
        },
        {
          text: 'До DNS Windows заглядывает в файл **hosts**: `C:\\Windows\\System32\\drivers\\etc\\hosts`. Записи в нем важнее DNS. Строка с # это комментарий.',
          task: 'Покажи содержимое файла hosts.',
          hint: 'type C:\\Windows\\System32\\drivers\\etc\\hosts',
          check: all(ran('type'), outputHas(/localhost/))
        },
        {
          text: 'Если направить сайт на `127.0.0.1` (это сам компьютер), он перестанет открываться. Так блокируют отвлекающие сайты и рекламу.\n\nСтроку дописывают в конец hosts через echo и две стрелки:\n\n`echo адрес имя_сайта>> путь_к_hosts`\n\nОдна стрелка `>` стерла бы весь файл. В одной строке можно указать несколько имен через пробел: `адрес имя1 имя2`.\n\nВ настоящей Windows менять hosts можно только из окна администратора.',
          task: 'Допиши в hosts строку 127.0.0.1 vk.com и проверь через ping vk.com, куда теперь ведет имя.',
          hint: 'echo 127.0.0.1 vk.com>> C:\\Windows\\System32\\drivers\\etc\\hosts\nping vk.com',
          check: all(c => hostsEntries(c.shell)['vk.com'] === '127.0.0.1', ranWith('ping', /vk\.com/i), outputHas(/127\.0\.0\.1/))
        },
        {
          text: 'А nslookup файл hosts не читает: он спрашивает DNS напрямую. Поэтому если ping и nslookup показывают разные адреса, загляни в hosts.',
          task: 'Проверь vk.com через nslookup.',
          hint: 'nslookup vk.com',
          check: ranWith('nslookup', /vk\.com/i, false)
        },
        {
          text: 'Windows запоминает найденные адреса в **кэше DNS**. `ipconfig /displaydns` его показывает, а `ipconfig /flushdns` очищает. Очистка помогает, когда сайт переехал на новый адрес, а компьютер помнит старый.',
          task: 'Очисти кэш DNS.',
          hint: 'ipconfig /flushdns',
          check: all(ranWith('ipconfig', /flushdns/i), outputHas(/успешно очищен/)),
          done: 'Теперь ты знаешь, как имя сайта превращается в адрес и где это может сломаться.'
        }
      ]
    },
    {
      id: 'w5-l5',
      title: 'Кто подключен',
      teaches: ['netstat', 'netstat -ano', 'arp -a'],
      steps: [
        {
          text: '`netstat` показывает активные подключения компьютера: локальный адрес и **порт**, удаленный адрес и состояние. Порт это номер двери в программу: 443 для защищенных сайтов, 80 для обычных.',
          task: 'Посмотри активные подключения.',
          hint: 'netstat',
          check: all(ran('netstat'), outputHas(/ESTABLISHED/))
        },
        {
          text: 'Самые полезные ключи склеивают в один: `netstat -ano`. -a все, включая порты в режиме ожидания (LISTENING), -n числами, -o номер процесса (PID).',
          task: 'Выведи все подключения с PID.',
          hint: 'netstat -ano',
          check: all(ranWith('netstat', /-a?n?o|-ano/i), outputHas(/LISTENING\s+\d+/))
        },
        {
          text: 'Чтобы найти, какая программа стоит за подключением, ищем ее PID в tasklist. Фильтр `/fi "pid eq номер"` покажет один процесс.',
          task: 'Узнай, какой программе принадлежит PID 3312.',
          hint: 'tasklist /fi "pid eq 3312"',
          check: all(ran('tasklist'), outputHas(/chrome\.exe/))
        },
        {
          text: 'Если процесс подозрительный, его закрывают по PID: `taskkill /f /pid номер`. Ключ `/f` закрывает принудительно, даже если программа сопротивляется. Подробнее про процессы будет в мире 6.',
          task: 'Закрой процесс с PID 3312.',
          hint: 'taskkill /f /pid 3312',
          check: c => c.last.some(x => x.name === 'taskkill') && !c.shell.processes.some(p => p.pid === 3312)
        },
        {
          text: '`arp -a` показывает соседей по домашней сети, которых компьютер уже видел: их IP и MAC. Неизвестный MAC в списке повод проверить, кто подключился к твоему Wi-Fi.',
          task: 'Выведи таблицу соседей.',
          hint: 'arp -a',
          check: all(ran('arp'), outputHas(/динамический/)),
          done: 'netstat, tasklist и arp вместе показывают, кто и с кем общается в сети.'
        }
      ]
    },
    {
      id: 'w5-l6',
      title: 'Интернет из консоли',
      teaches: ['curl', 'curl -I', 'curl -o'],
      setup: { cwd: DL },
      steps: [
        {
          text: 'В Windows 10 и 11 есть **curl**: он скачивает страницы и файлы прямо в консоли. Без ключей curl печатает ответ сервера на экран.\n\nСайт ifconfig.me отвечает одной строкой: твоим внешним IP-адресом, под которым тебя видит интернет. Он отличается от адреса 192.168.x.x из ipconfig.',
          task: 'Узнай свой внешний IP-адрес.',
          hint: 'curl ifconfig.me',
          check: all(ran('curl'), outputHas(/^\d+\.\d+\.\d+\.\d+$/))
        },
        {
          text: 'Некоторые сайты сделаны специально для консоли. Например, погода: `curl wttr.in/Berlin?format=3`.',
          task: 'Узнай погоду в Saarlouis.',
          hint: 'curl wttr.in/Saarlouis?format=3',
          check: all(ran('curl'), outputHas(/Saarlouis/i))
        },
        {
          text: 'Ключ `-I` запрашивает только заголовки ответа. Первая строка содержит **код**: 200 все хорошо, 404 страницы нет, 500 ошибка на сервере.',
          task: 'Проверь заголовки ответа example.com.',
          hint: 'curl -I example.com',
          check: all(ranWith('curl', /-I/), outputHas(/HTTP\/1\.1 200/))
        },
        {
          text: '`-o имя` сохраняет ответ в файл вместо экрана. Так скачивают что угодно.',
          task: 'Скачай https://cmd.trainer/notes.txt в файл notes.txt и выведи его на экран.',
          hint: 'curl -o notes.txt https://cmd.trainer/notes.txt\ntype notes.txt',
          check: all(isFile(`${DL}\\notes.txt`), ran('type'), outputHas(/Заметки с сервера/)),
          done: 'Мир сети пройден. Впереди испытание.'
        }
      ]
    }
  ],
  missions: [
    {
      id: 'w5-m1',
      title: 'Пропал интернет',
      story: 'Брат что-то набрал в консоли, и интернет пропал: сайты не открываются, а ipconfig показывает, что среда передачи недоступна. Верни компьютеру адрес и докажи, что google.com снова отвечает.',
      setup: { prepare: sh => { sh.netUp = false } },
      check: c => c.shell.netUp && pingOk(/google/)(c),
      hints: ['Посмотри ipconfig: у адаптера нет адреса.', 'У ipconfig есть ключ, который заново просит адрес у роутера.', 'ipconfig /renew\nping google.com'],
      par: 2,
      solution: 'ipconfig /renew\nping google.com'
    },
    {
      id: 'w5-m2',
      title: 'Фокус на учебе',
      story: 'Перед сессией хочется закрыть себе доступ к youtube.com и vk.com. Сделай так, чтобы оба имени вели на сам компьютер (127.0.0.1), и проверь хотя бы одно через ping.',
      check: c => {
        const h = hostsEntries(c.shell)
        return h['youtube.com'] === '127.0.0.1' && h['vk.com'] === '127.0.0.1' && c.all.some(x => x.name === 'ping' && /youtube|vk/i.test(x.argsRaw))
      },
      hints: ['Имена направляются в файле hosts.', 'Дописывай строки через >>, иначе сотрешь файл. В одной строке можно указать несколько имен.', 'echo 127.0.0.1 youtube.com vk.com>> C:\\Windows\\System32\\drivers\\etc\\hosts\nping -n 1 vk.com'],
      par: 2,
      solution: 'echo 127.0.0.1 youtube.com vk.com>> C:\\Windows\\System32\\drivers\\etc\\hosts\nping -n 1 vk.com'
    },
    {
      id: 'w5-m3',
      title: 'Шпион на порту',
      story: 'Антивирус шепчет, что кто-то держит подключение на порту 4444 к странному адресу. Найди, какой процесс это делает, и закрой его. Ничего лишнего не трогай.',
      setup: {
        prepare: sh => {
          sh.processes.push({ pid: 6666, name: 'svch0st.exe', memKb: 8_120, session: 'Console' })
          sh.sys.conns.push({ proto: 'TCP', local: '192.168.178.24:4444', remote: '45.66.12.9:8080', state: 'ESTABLISHED', pid: 6666 })
        }
      },
      check: c => !c.shell.processes.some(p => p.pid === 6666) && c.shell.processes.some(p => p.name === 'svchost.exe') && c.shell.processes.some(p => p.name === 'chrome.exe'),
      hints: ['Подключения с номерами процессов показывает netstat с ключом -o.', 'netstat -ano | find "4444" даст PID, а taskkill /pid закроет его. Обрати внимание: имя процесса маскируется под системное.', 'netstat -ano | find "4444"\ntaskkill /f /pid 6666'],
      par: 2,
      solution: 'netstat -ano | find "4444"\ntaskkill /f /pid 6666'
    },
    {
      id: 'w5-m4',
      title: 'Отчет для провайдера',
      story: 'Провайдер просит прислать сведения о сети. Создай на рабочем столе файл сеть.txt: в нем должны быть полные настройки из ipconfig /all и результат проверки связи с ya.ru.',
      check: all(fileHas(`${D}\\сеть.txt`, /Физический адрес/), fileHas(`${D}\\сеть.txt`, /Статистика Ping/)),
      hints: ['Вывод команды попадает в файл через >, а дописывается через >>.', 'Сначала ipconfig /all в файл, потом ping с дозаписью.', 'ipconfig /all > Desktop\\сеть.txt\nping ya.ru >> Desktop\\сеть.txt'],
      par: 2,
      solution: 'ipconfig /all > Desktop\\сеть.txt\nping ya.ru >> Desktop\\сеть.txt'
    },
    {
      id: 'w5-m5',
      title: 'Скрипт из сети',
      story: 'Одногруппник выложил полезный скрипт по адресу https://cmd.trainer/hello.bat. Скачай его в Downloads под тем же именем и запусти.',
      check: c => isFile(`${DL}\\hello.bat`)(c) && ranBatch(c) && outputHas(/из интернета/)(c),
      hints: ['Скачивает curl, имя файла задает ключ -o (или -O, тогда имя берется из адреса).', 'Перейди в Downloads, скачай и запусти по имени.', 'cd Downloads\ncurl -O https://cmd.trainer/hello.bat\nhello'],
      par: 3,
      solution: 'cd Downloads\ncurl -O https://cmd.trainer/hello.bat\nhello'
    },
    {
      id: 'w5-m6',
      title: 'Дозорный',
      story: 'В Documents лежит sites.txt со списком сайтов. Напиши check.bat, который проверяет каждый сайт одним ping и пишет имя OK, если тот отвечает, или имя НЕТ, если нет. Запусти его.',
      setup: { cwd: `${HOME}\\Documents`, files: { 'Users\\user\\Documents\\sites.txt': 'ya.ru\r\nmicrosoft.com\r\ngithub.com\r\n' } },
      check: c => {
        if (!isFile(`${HOME}\\Documents\\check.bat`)(c) || !c.all.some(x => x.kind === 'batch')) return false
        const r = runScript(c, 'check')
        return !!r && /ya\.ru\s+OK/i.test(r.out) && /microsoft\.com\s+НЕТ/i.test(r.out) && /github\.com\s+OK/i.test(r.out)
      },
      hints: ['Строки файла перебирает for /f, а успех ping видно по коду возврата.', 'После ping ставь && echo ... OK || echo ... НЕТ. Вывод самого ping спрячь в nul. При записи через echo спецсимволы экранируются ^.', 'echo @for /f %%s in (sites.txt) do @ping -n 1 %%s ^>nul ^&^& echo %%s OK ^|^| echo %%s НЕТ> check.bat\ncheck'],
      par: 2,
      solution: 'echo @for /f %%s in (sites.txt) do @ping -n 1 %%s ^>nul ^&^& echo %%s OK ^|^| echo %%s НЕТ> check.bat\ncheck'
    }
  ]
}
