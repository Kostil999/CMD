import type { CommandDef, Shell } from '../shell'
import { msg } from '../messages'

const HOSTS: Record<string, string> = {
  'google.com': '142.250.185.78',
  'www.google.com': '142.250.185.100',
  'ya.ru': '77.88.55.242',
  'yandex.ru': '77.88.44.55',
  'github.com': '140.82.121.4',
  'wikipedia.org': '185.15.59.224',
  'microsoft.com': '20.70.246.20',
  'localhost': '127.0.0.1',
  'router': '192.168.178.1',
  'fritz.box': '192.168.178.1',
  'desktop-cmd': '192.168.178.24'
}

/** Hosts that exist but drop ICMP, to show "Превышен интервал ожидания". */
const SILENT = new Set(['microsoft.com', '20.70.246.20', '10.0.0.99'])

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/
export const HOSTS_FILE = 'C:\\Windows\\System32\\drivers\\etc\\hosts'

/** Entries from the hosts file: name -> ip. Lines starting with # are comments. */
export function hostsEntries(shell: Shell): Record<string, string> {
  const out: Record<string, string> = {}
  if (!shell.fs.isFile(HOSTS_FILE)) return out
  for (const raw of shell.fs.readFile(HOSTS_FILE).split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim()
    if (!line) continue
    const [ip, ...names] = line.split(/\s+/)
    if (!IPV4.test(ip)) continue
    for (const n of names) out[n.toLowerCase()] = ip
  }
  return out
}

/** Name to IP like Windows does: hosts file first, then DNS. useHosts=false for nslookup. */
export function resolveHost(shell: Shell, host: string, useHosts = true): string | null {
  const key = host.toLowerCase()
  if (IPV4.test(host)) return host
  if (useHosts) { const h = hostsEntries(shell)[key]; if (h) return h }
  if (!shell.netUp && key !== 'localhost') return null
  return HOSTS[key] ?? null
}

function reverse(ip: string): string | null {
  for (const [k, v] of Object.entries(HOSTS)) if (v === ip && !k.startsWith('www.')) return k
  return null
}

function seeded(seed: string): () => number {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

const ipconfig: CommandDef = {
  names: ['ipconfig'],
  summary: 'Сетевые настройки компьютера.',
  usage: [
    'Вывод сетевых настроек (IP-адрес, маска, шлюз).',
    '',
    'IPCONFIG [/ALL | /FLUSHDNS | /DISPLAYDNS | /RELEASE | /RENEW]',
    '',
    '  /ALL        Подробные сведения, включая MAC-адрес и DNS-серверы.',
    '  /FLUSHDNS   Очистить кэш DNS.',
    '  /DISPLAYDNS Показать кэш DNS: какие имена компьютер уже узнавал.',
    '  /RELEASE    Освободить IP-адрес.',
    '  /RENEW      Получить IP-адрес заново.'
  ].join('\n'),
  run(ctx) {
    const a = ctx.args[0]?.toLowerCase()
    ctx.out('')
    ctx.out('Настройка протокола IP для Windows')
    ctx.out('')
    if (a === '/flushdns') { ctx.shell.sys.dns = {}; ctx.out('Кэш сопоставителя DNS успешно очищен.'); return 0 }
    if (a === '/displaydns') {
      const entries = Object.entries(ctx.shell.sys.dns)
      if (!entries.length) { ctx.out('Не удается отобразить кэш сопоставителя DNS.'); return 1 }
      for (const [name, ip] of entries) {
        ctx.out(`    ${name}`)
        ctx.out('    ----------------------------------------')
        ctx.out(`    Имя записи. . . . . . : ${name}`)
        ctx.out('    Тип записи. . . . . . : 1')
        ctx.out(`    A (узел) запись . . . : ${ip}`)
        ctx.out('')
      }
      return 0
    }
    if (a && !['/all', '/release', '/renew'].includes(a)) { ctx.err(`Ошибка: нераспознанный или неполный параметр командной строки.`); return 1 }
    const all = a === '/all'
    if (all) {
      ctx.out(`   Имя компьютера  . . . . . . . . . : ${ctx.shell.computer}`)
      ctx.out('   Основной DNS-суффикс  . . . . . . : ')
      ctx.out('   Тип узла. . . . . . . . . . . . . : Гибридный')
      ctx.out('   IP-маршрутизация включена . . . . : Нет')
      ctx.out('')
    }
    ctx.out('Адаптер Ethernet Ethernet:')
    ctx.out('')
    if (a === '/release') ctx.shell.netUp = false
    if (a === '/renew') ctx.shell.netUp = true
    if (!ctx.shell.netUp) {
      ctx.out('   Состояние среды. . . . . . . . : Среда передачи недоступна.')
      ctx.out('   DNS-суффикс подключения . . . . . : ')
      return 0
    }
    ctx.out('   DNS-суффикс подключения . . . . . : fritz.box')
    if (all) {
      ctx.out('   Описание. . . . . . . . . . . . . : Realtek PCIe GbE Family Controller')
      ctx.out('   Физический адрес. . . . . . . . . : 3C-7C-3F-A1-5B-22')
      ctx.out('   DHCP включен. . . . . . . . . . . : Да')
    }
    ctx.out('   IPv4-адрес. . . . . . . . . . . . : 192.168.178.24')
    ctx.out('   Маска подсети . . . . . . . . . . : 255.255.255.0')
    ctx.out('   Основной шлюз. . . . . . . . . : 192.168.178.1')
    if (all) {
      ctx.out('   DHCP-сервер. . . . . . . . . . . : 192.168.178.1')
      ctx.out('   DNS-серверы. . . . . . . . . . . : 192.168.178.1')
    }
    return 0
  }
}

const ping: CommandDef = {
  names: ['ping'],
  summary: 'Проверка связи с другим компьютером.',
  usage: [
    'Проверка связи с узлом сети.',
    '',
    'PING [-n число] [-l размер] узел',
    '',
    '  -n число    Сколько запросов отправить (по умолчанию 4).',
    '  -l размер   Размер пакета в байтах (по умолчанию 32).',
    '  узел        Имя (google.com) или IP-адрес (8.8.8.8).'
  ].join('\n'),
  run(ctx) {
    let count = 4
    let size = 32
    let host: string | undefined
    for (let i = 0; i < ctx.args.length; i++) {
      const a = ctx.args[i].toLowerCase()
      if (a === '-n' || a === '/n') { count = Math.max(1, Math.min(20, parseInt(ctx.args[++i] ?? '4', 10) || 4)) }
      else if (a === '-l' || a === '/l') { size = Math.max(0, Math.min(65500, parseInt(ctx.args[++i] ?? '32', 10) || 32)) }
      else if (a === '-t' || a === '/t') { count = 4 }
      else if (!a.startsWith('-') && !a.startsWith('/')) host = ctx.args[i]
    }
    if (!host) { ctx.out(ping.usage); return 1 }
    const key = host.toLowerCase()
    const isIp = IPV4.test(host)
    if (!ctx.shell.netUp && !key.startsWith('127.') && key !== 'localhost') {
      const viaHosts = !isIp && hostsEntries(ctx.shell)[key]
      if (!isIp && !viaHosts) { ctx.err(msg.pingUnknownHost(host)); return 1 }
      const shown = viaHosts ? `${host} [${viaHosts}]` : host
      ctx.out('')
      ctx.out(`Обмен пакетами с ${shown} с ${size} байтами данных:`)
      for (let i = 0; i < count; i++) ctx.out('PING: сбой передачи. Общий сбой.')
      ctx.out('')
      ctx.out(`Статистика Ping для ${viaHosts || host}:`)
      ctx.out(`    Пакетов: отправлено = ${count}, получено = 0, потеряно = ${count}`)
      ctx.out('    (100% потерь)')
      return 1
    }
    const ip = resolveHost(ctx.shell, host)
    if (!ip) { ctx.err(msg.pingUnknownHost(host)); return 1 }
    if (!isIp) ctx.shell.sys.dns[key] = ip
    const rnd = seeded(key)
    const local = ip.startsWith('192.168.') || ip.startsWith('127.')
    const base = ip.startsWith('127.') ? 0 : local ? 1 : 10 + Math.floor(rnd() * 30)
    const silent = SILENT.has(key) || SILENT.has(ip) || ip.startsWith('10.') || ip === '0.0.0.0'
    const title = isIp ? ip : `${host} [${ip}]`
    ctx.out('')
    ctx.out(`Обмен пакетами с ${title} с ${size} байтами данных:`)
    const times: number[] = []
    for (let i = 0; i < count; i++) {
      if (silent) { ctx.out('Превышен интервал ожидания для запроса.'); continue }
      const t = Math.max(0, base + Math.floor(rnd() * 6) - 2)
      times.push(t)
      ctx.out(`Ответ от ${ip}: число байт=${size} время${t < 1 ? '<1' : '=' + t}мс TTL=${local ? 128 : 117}`)
    }
    const got = times.length
    ctx.out('')
    ctx.out(`Статистика Ping для ${ip}:`)
    ctx.out(`    Пакетов: отправлено = ${count}, получено = ${got}, потеряно = ${count - got}`)
    ctx.out(`    (${Math.round(((count - got) / count) * 100)}% потерь)`)
    if (got) {
      const min = Math.min(...times)
      const max = Math.max(...times)
      const avg = Math.round(times.reduce((s, x) => s + x, 0) / got)
      ctx.out('Приблизительное время приема-передачи в мс:')
      ctx.out(`    Минимальное = ${min}мсек, Максимальное = ${max} мсек, Среднее = ${avg} мсек`)
    }
    return got ? 0 : 1
  }
}

// ---------- tracert ----------

const tracert: CommandDef = {
  names: ['tracert'],
  summary: 'Маршрут пакетов до узла сети.',
  usage: [
    'Трассировка маршрута: через какие узлы идут пакеты до цели.',
    '',
    'TRACERT [-d] [-h число] узел',
    '',
    '  -d          Не определять имена узлов (быстрее).',
    '  -h число    Максимальное число прыжков (по умолчанию 30).'
  ].join('\n'),
  run(ctx) {
    let noNames = false
    let max = 30
    let host: string | undefined
    for (let i = 0; i < ctx.args.length; i++) {
      const a = ctx.args[i].toLowerCase()
      if (a === '-d' || a === '/d') noNames = true
      else if (a === '-h' || a === '/h') max = Math.max(1, Math.min(30, parseInt(ctx.args[++i] ?? '30', 10) || 30))
      else if (!a.startsWith('-') && !a.startsWith('/')) host = ctx.args[i]
    }
    if (!host) { ctx.out(tracert.usage); return 1 }
    const ip = resolveHost(ctx.shell, host)
    if (!ip) { ctx.err(`Не удается разрешить системное имя узла ${host}.`); return 1 }
    if (!ctx.shell.netUp && !ip.startsWith('127.')) {
      ctx.out('')
      ctx.out(`Трассировка маршрута к ${ip} с максимальным числом прыжков ${max}`)
      ctx.out('')
      ctx.out('  1  Передача завершилась сбоем. Общий сбой.')
      ctx.out('')
      ctx.out('Трассировка завершена.')
      return 1
    }
    const rnd = seeded('t' + ip)
    const name = (n: string, addr: string) => noNames ? addr : `${n} [${addr}]`
    const hops: [string, string][] = ip.startsWith('127.') || ip.startsWith('192.168.')
      ? [[ip === '192.168.178.1' ? 'fritz.box' : 'localhost', ip]]
      : [['fritz.box', '192.168.178.1'], ['', '100.64.0.1'], ['ae3.core1.fra.net', '62.53.12.177'], ['decix-fra.net', '80.81.192.' + (10 + Math.floor(rnd() * 200))], ['', ip]]
    const silent = SILENT.has(ip) || SILENT.has(host.toLowerCase()) || ip.startsWith('10.')
    ctx.out('')
    ctx.out(IPV4.test(host) || noNames ? `Трассировка маршрута к ${ip}` : `Трассировка маршрута к ${host} [${ip}]`)
    ctx.out(`с максимальным числом прыжков ${max}:`)
    ctx.out('')
    let n = 0
    const ms = (t: number) => (t < 1 ? '<1 мс' : `${t} мс`).padStart(8)
    for (let i = 0; i < hops.length && n < max; i++) {
      n++
      const [h, addr] = hops[i]
      const last = i === hops.length - 1
      if (silent && last) {
        for (let k = 0; k < 3 && n <= max; k++) { ctx.out(`${String(n).padStart(3)}     *        *        *     Превышен интервал ожидания для запроса.`); n++ }
        break
      }
      if (!h && !last && !noNames) { ctx.out(`${String(n).padStart(3)}     *        *        *     Превышен интервал ожидания для запроса.`); continue }
      const base = i === 0 ? 0 : 5 + i * 3
      const t = () => Math.max(0, base + Math.floor(rnd() * 4))
      const label = last ? (IPV4.test(host) ? (reverse(addr) && !noNames ? name(reverse(addr)!, addr) : addr) : name(host, addr)) : (h ? name(h, addr) : addr)
      ctx.out(`${String(n).padStart(3)}${ms(t())}${ms(t())}${ms(t())}  ${label}`)
    }
    ctx.out('')
    ctx.out('Трассировка завершена.')
    return 0
  }
}

// ---------- nslookup ----------

const nslookup: CommandDef = {
  names: ['nslookup'],
  summary: 'Запрос к DNS: какой IP-адрес у имени.',
  usage: [
    'Запрос к DNS-серверу.',
    '',
    'NSLOOKUP имя [сервер]',
    '',
    '  имя      Имя сайта или IP-адрес.',
    '  сервер   Спросить у другого DNS-сервера, например 8.8.8.8.',
    '',
    'NSLOOKUP спрашивает DNS напрямую и не смотрит в файл hosts.'
  ].join('\n'),
  run(ctx) {
    const pos = ctx.args.filter(a => !a.startsWith('-'))
    const server = pos[1]
    const srvName = server ? (server === '8.8.8.8' ? 'dns.google' : server === '1.1.1.1' ? 'one.one.one.one' : 'UnKnown') : 'fritz.box'
    const srvIp = server ?? '192.168.178.1'
    if (!ctx.shell.netUp) {
      ctx.err(`*** Не удается найти имя сервера для адреса ${srvIp}: No response from server`)
      ctx.out(`Сервер:  UnKnown`)
      ctx.out(`Address:  ${srvIp}`)
      ctx.out('')
      return 1
    }
    ctx.out(`Сервер:  ${srvName}`)
    ctx.out(`Address:  ${srvIp}`)
    ctx.out('')
    const name = pos[0]
    if (!name) { ctx.out('(тренажёр: укажи имя, например nslookup google.com)'); return 0 }
    if (IPV4.test(name)) {
      const r = reverse(name)
      if (!r) { ctx.err(`*** ${srvName} не удается найти ${name}: Non-existent domain`); return 1 }
      ctx.out(`Имя:     ${r}`)
      ctx.out(`Address:  ${name}`)
      ctx.out('')
      return 0
    }
    const ip = resolveHost(ctx.shell, name, false)
    if (!ip) { ctx.err(`*** ${srvName} не удается найти ${name}: Non-existent domain`); return 1 }
    if (!name.toLowerCase().startsWith('localhost') && !ip.startsWith('192.168.')) ctx.out('Не заслуживающий доверия ответ:')
    ctx.out(`Имя:     ${name}`)
    ctx.out(`Address:  ${ip}`)
    ctx.out('')
    return 0
  }
}

// ---------- netstat ----------

const PORT_NAMES: Record<string, string> = { '443': 'https', '80': 'http', '135': 'epmap', '445': 'microsoft-ds', '5353': 'mdns' }

const netstat: CommandDef = {
  names: ['netstat'],
  summary: 'Сетевые подключения и открытые порты.',
  usage: [
    'Вывод активных сетевых подключений.',
    '',
    'NETSTAT [-a] [-n] [-o] [-b]',
    '',
    '  -a   Все подключения и порты, которые ждут подключения (LISTENING).',
    '  -n   Адреса и порты числами, без имен (быстрее).',
    '  -o   Показать PID процесса, которому принадлежит подключение.',
    '  -b   Показать имя программы (нужны права администратора).',
    '',
    'Ключи можно склеить: netstat -ano'
  ].join('\n'),
  run(ctx) {
    const flags = new Set<string>()
    for (const a of ctx.args) if (/^[-/]/.test(a)) for (const ch of a.slice(1).toLowerCase()) flags.add(ch)
    if (flags.has('b') && !ctx.shell.sys.admin) { ctx.err('Для запрошенной операции требуется повышение прав.'); return 1 }
    const numeric = flags.has('n')
    const addr = (s: string, remote: boolean) => {
      if (numeric) return s
      const i = s.lastIndexOf(':')
      const ip = s.slice(0, i)
      const port = s.slice(i + 1)
      const host = ip === '0.0.0.0' || ip === '*' ? ip : remote ? (reverse(ip) ?? ip) : ctx.shell.computer
      return `${host}:${PORT_NAMES[port] ?? port}`
    }
    const list = ctx.shell.sys.conns.filter(c => flags.has('a') || (c.state !== 'LISTENING' && c.proto === 'TCP'))
    ctx.out('')
    ctx.out('Активные подключения')
    ctx.out('')
    ctx.out('  Имя    Локальный адрес        Внешний адрес          Состояние' + (flags.has('o') ? '       PID' : ''))
    for (const c of list) {
      ctx.out(`  ${c.proto.padEnd(7)}${addr(c.local, false).padEnd(23)}${addr(c.remote, true).padEnd(23)}${c.state.padEnd(16)}${flags.has('o') ? c.pid : ''}`.trimEnd())
      if (flags.has('b')) ctx.out(` [${ctx.shell.processes.find(p => p.pid === c.pid)?.name ?? 'System'}]`)
    }
    return 0
  }
}

// ---------- curl ----------

interface Site { body: string; type: string; status?: number }

const SITES: Record<string, Site> = {
  'example.com': { body: '<!doctype html>\n<html>\n<head><title>Example Domain</title></head>\n<body><h1>Example Domain</h1></body>\n</html>', type: 'text/html; charset=UTF-8' },
  'ifconfig.me': { body: '93.184.12.7', type: 'text/plain' },
  'wttr.in/berlin?format=3': { body: 'Berlin: +3 C, облачно', type: 'text/plain; charset=utf-8' },
  'wttr.in/saarlouis?format=3': { body: 'Saarlouis: +5 C, дождь', type: 'text/plain; charset=utf-8' },
  'wttr.in/moscow?format=3': { body: 'Moscow: -6 C, снег', type: 'text/plain; charset=utf-8' },
  'api.github.com/zen': { body: 'Keep it logically awesome.', type: 'application/json; charset=utf-8' },
  'cmd.trainer/hello.bat': { body: '@echo off\r\necho Скрипт из интернета работает!\r\n', type: 'application/octet-stream' },
  'cmd.trainer/notes.txt': { body: 'Заметки с сервера.\r\nВторая строка.\r\n', type: 'text/plain; charset=utf-8' },
  'cmd.trainer/tools.zip': { body: 'PK'.repeat(800), type: 'application/zip' },
  'cmd.trainer/status': { body: '{"server":"ok","version":"2.4.1"}', type: 'application/json' },
  'localhost:8080': { body: '<h1>Мой сервер работает</h1>', type: 'text/html' }
}
const DOWN = new Set(['cmd.trainer/old', 'example.com/missing'])

const curl: CommandDef = {
  names: ['curl'],
  summary: 'Загрузка страниц и файлов из интернета.',
  usage: [
    'curl.exe: запросы к сайтам и загрузка файлов.',
    '',
    'CURL [-I] [-s] [-L] [-o файл | -O] адрес',
    '',
    '  -I      Только заголовки ответа (код 200, 404 и тип данных).',
    '  -o файл Сохранить ответ в файл.',
    '  -O      Сохранить под именем из адреса.',
    '  -s      Тихо, без индикатора загрузки.',
    '  -L      Идти по перенаправлениям.'
  ].join('\n'),
  run(ctx) {
    let head = false
    let silent = false
    let outFile: string | null = null
    let remoteName = false
    let url: string | undefined
    for (let i = 0; i < ctx.args.length; i++) {
      const a = ctx.args[i]
      if (a === '-I' || a === '--head') head = true
      else if (a === '-s' || a === '--silent') silent = true
      else if (a === '-L' || a === '-v') { /* accepted */ }
      else if (a === '-o' || a === '--output') outFile = ctx.args[++i] ?? null
      else if (a === '-O' || a === '--remote-name') remoteName = true
      else if (/^-/.test(a)) { ctx.err(`curl: option ${a}: is unknown`); return 2 }
      else url = a
    }
    if (!url) { ctx.err("curl: try 'curl --help' for more information"); return 2 }
    const clean = url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
    const host = clean.split(/[/:?]/)[0].toLowerCase()
    const known = Object.keys(SITES).some(k => k.split(/[/:?]/)[0] === host) || !!resolveHost(ctx.shell, host)
    if (!known || (!ctx.shell.netUp && host !== 'localhost')) { ctx.err(`curl: (6) Could not resolve host: ${host}`); return 6 }
    const site = SITES[clean.toLowerCase()] ?? (DOWN.has(clean.toLowerCase()) || clean.includes('/') ? null : { body: `<html><body>${host}</body></html>`, type: 'text/html' })
    const status = site ? 200 : 404
    if (head) {
      ctx.out(`HTTP/1.1 ${status} ${status === 200 ? 'OK' : 'Not Found'}`)
      ctx.out(`Content-Type: ${site?.type ?? 'text/html'}`)
      ctx.out(`Content-Length: ${site?.body.length ?? 9}`)
      ctx.out('Server: nginx')
      ctx.out('')
      return 0
    }
    const body = site ? site.body : 'Not Found'
    if (remoteName) outFile = clean.split('/').pop() || 'index.html'
    if (outFile) {
      ctx.shell.fs.writeFile(ctx.shell.resolve(outFile), body)
      if (!silent) {
        ctx.err('  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current')
        ctx.err('                                 Dload  Upload   Total   Spent    Left  Speed')
        ctx.err(`100  ${String(body.length).padStart(5)}  100  ${String(body.length).padStart(5)}    0     0  ${String(body.length * 9).padStart(6)}      0 --:--:-- --:--:-- --:--:-- ${String(body.length * 9).padStart(6)}`)
      }
      return 0
    }
    for (const l of body.split(/\r?\n/)) if (l) ctx.out(l)
    return 0
  }
}

// ---------- getmac, arp ----------

const getmac: CommandDef = {
  names: ['getmac'],
  summary: 'MAC-адрес сетевой карты.',
  usage: 'Вывод физических (MAC) адресов сетевых адаптеров.\n\nGETMAC [/V]',
  run(ctx) {
    ctx.out('')
    ctx.out('Физический адрес    Имя транспорта')
    ctx.out('=================== ==========================================================')
    ctx.out(ctx.shell.netUp ? '3C-7C-3F-A1-5B-22   \\Device\\Tcpip_{4D36E972-E325-11CE-BFC1-08002BE10318}' : '3C-7C-3F-A1-5B-22   Носитель отключен')
    return 0
  }
}

const arp: CommandDef = {
  names: ['arp'],
  summary: 'Таблица соседей: IP и MAC в локальной сети.',
  usage: 'Отображение таблицы ARP: какие устройства в локальной сети уже известны компьютеру.\n\nARP -A',
  run(ctx) {
    if (!/^[-/]a$/i.test(ctx.args[0] ?? '')) { ctx.out(arp.usage); return 1 }
    ctx.out('')
    ctx.out('Интерфейс: 192.168.178.24 --- 0x7')
    ctx.out('  адрес в Интернете      Физический адрес      Тип')
    ctx.out('  192.168.178.1          dc-39-6f-12-ab-01     динамический')
    ctx.out('  192.168.178.31         a4-83-e7-55-10-9c     динамический')
    ctx.out('  192.168.178.44         b8-27-eb-3a-77-02     динамический')
    ctx.out('  192.168.178.255        ff-ff-ff-ff-ff-ff     статический')
    ctx.out('  224.0.0.22             01-00-5e-00-00-16     статический')
    return 0
  }
}

export const netCommands: CommandDef[] = [ipconfig, ping, tracert, nslookup, netstat, curl, getmac, arp]
