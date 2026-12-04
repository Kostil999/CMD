import type { CommandDef } from '../shell'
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
    'IPCONFIG [/ALL | /FLUSHDNS | /RELEASE | /RENEW]',
    '',
    '  /ALL        Подробные сведения, включая MAC-адрес и DNS-серверы.',
    '  /FLUSHDNS   Очистить кэш DNS.',
    '  /RELEASE    Освободить IP-адрес.',
    '  /RENEW      Получить IP-адрес заново.'
  ].join('\n'),
  run(ctx) {
    const a = ctx.args[0]?.toLowerCase()
    ctx.out('')
    ctx.out('Настройка протокола IP для Windows')
    ctx.out('')
    if (a === '/flushdns') { ctx.out('Кэш сопоставителя DNS успешно очищен.'); return 0 }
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
    if (!ctx.shell.netUp && !key.startsWith('127.') && key !== 'localhost') {
      if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) { ctx.err(msg.pingUnknownHost(host)); return 1 }
      ctx.out('')
      ctx.out(`Обмен пакетами с ${host} с ${size} байтами данных:`)
      for (let i = 0; i < count; i++) ctx.out('PING: сбой передачи. Общий сбой.')
      ctx.out('')
      ctx.out(`Статистика Ping для ${host}:`)
      ctx.out(`    Пакетов: отправлено = ${count}, получено = 0, потеряно = ${count}`)
      ctx.out('    (100% потерь)')
      return 1
    }
    let ip = HOSTS[key]
    if (!ip && /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) ip = host
    if (!ip) { ctx.err(msg.pingUnknownHost(host)); return 1 }
    const rnd = seeded(key)
    const local = ip.startsWith('192.168.') || ip.startsWith('127.')
    const base = ip.startsWith('127.') ? 0 : local ? 1 : 10 + Math.floor(rnd() * 30)
    const silent = SILENT.has(key) || SILENT.has(ip) || (ip.startsWith('10.'))
    const title = HOSTS[key] ? `${host} [${ip}]` : ip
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

export const netCommands: CommandDef[] = [ipconfig, ping]
