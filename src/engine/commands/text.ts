import type { CommandDef, CommandContext } from '../shell'
import { msg } from '../messages'

function readInputs(ctx: CommandContext, files: string[]): { name: string | null; lines: string[] }[] | null {
  const fs = ctx.shell.fs
  if (!files.length) {
    if (ctx.stdin === null) return [{ name: null, lines: [] }]
    return [{ name: null, lines: splitLines(ctx.stdin) }]
  }
  const out: { name: string | null; lines: string[] }[] = []
  for (const f of files) {
    const hits = fs.glob(ctx.shell.cwd, f).filter(h => fs.isFile(h))
    if (!hits.length) {
      ctx.err(ctx.name === 'find' ? msg.findNoFile(f) : `FINDSTR: не удается открыть ${f}`)
      continue
    }
    for (const h of hits) out.push({ name: h, lines: splitLines(fs.readFile(h)) })
  }
  return out
}

function splitLines(s: string): string[] {
  const lines = s.replace(/\r\n/g, '\n').split('\n')
  if (lines[lines.length - 1] === '') lines.pop()
  return lines
}

const find: CommandDef = {
  names: ['find'],
  summary: 'Поиск строки текста в файлах или в выводе другой команды.',
  usage: [
    'Поиск текстовой строки в одном или нескольких файлах.',
    '',
    'FIND [/V] [/C] [/N] [/I] "строка" [[диск:][путь]имя_файла[ ...]]',
    '',
    '  /V   Вывести строки, которые НЕ содержат строку.',
    '  /C   Вывести только количество найденных строк.',
    '  /N   Показать номера строк.',
    '  /I   Не учитывать регистр букв.',
    '  "строка"  Искомый текст, обязательно в кавычках.',
    '',
    'Без имени файла FIND читает вывод другой команды: dir | find "txt"'
  ].join('\n'),
  run(ctx) {
    const flags = new Set<string>()
    let needle: string | null = null
    const files: string[] = []
    // the search string must be quoted: look at the raw text to know that
    const rawTokens = ctx.argsRaw.match(/"[^"]*"|\S+/g) ?? []
    for (const t of rawTokens) {
      if (/^\/[vcni]$/i.test(t)) flags.add(t[1].toLowerCase())
      else if (needle === null && t.startsWith('"')) needle = t.slice(1, -1)
      else if (needle === null) { ctx.err('FIND: неправильный формат параметра'); return 2 }
      else files.push(t.replace(/^"|"$/g, ''))
    }
    if (needle === null) { ctx.err('FIND: неправильный формат параметра'); return 2 }
    const inputs = readInputs(ctx, files)
    if (!inputs) return 1
    const ci = flags.has('i')
    const test = (l: string) => {
      const hit = ci ? l.toLowerCase().includes(needle!.toLowerCase()) : l.includes(needle!)
      return flags.has('v') ? !hit : hit
    }
    let total = 0
    for (const inp of inputs) {
      const matched: string[] = []
      inp.lines.forEach((l, i) => { if (test(l)) matched.push(flags.has('n') ? `[${i + 1}]${l}` : l) })
      total += matched.length
      if (inp.name) {
        const label = `---------- ${ctx.shell.fs.baseName(inp.name).toUpperCase()}`
        if (flags.has('c')) { ctx.out(`${label}: ${matched.length}`); continue }
        ctx.out('')
        ctx.out(label)
      } else if (flags.has('c')) { ctx.out(String(matched.length)); continue }
      for (const m of matched) ctx.out(m)
    }
    return total > 0 ? 0 : 1
  }
}

const findstr: CommandDef = {
  names: ['findstr'],
  summary: 'Поиск строк в файлах (несколько слов, регулярные выражения).',
  usage: [
    'Поиск строк в файлах.',
    '',
    'FINDSTR [/I] [/N] [/V] [/C:строка] [/R] строки [файлы]',
    '',
    '  /I         Не учитывать регистр.',
    '  /N         Показать номера строк.',
    '  /V         Строки без совпадений.',
    '  /C:строка  Искать строку целиком, вместе с пробелами.',
    '  /R         Строки поиска это регулярные выражения: . * ^ $ [abc].',
    '',
    'Несколько слов через пробел ищутся по ИЛИ: findstr "кот пес" file.txt'
  ].join('\n'),
  run(ctx) {
    const flags = new Set<string>()
    const literals: string[] = []
    const rest: string[] = []
    for (const a of ctx.args) {
      const m = /^\/c:(.*)$/i.exec(a)
      if (m) { literals.push(m[1]); continue }
      if (/^\/[invrsxbe]+$/i.test(a)) { for (const c of a.slice(1).toLowerCase()) flags.add(c); continue }
      rest.push(a)
    }
    let patterns: string[] = literals
    let files = rest
    if (!literals.length) {
      if (!rest.length) { ctx.err('FINDSTR: неверный аргумент'); return 2 }
      patterns = rest[0].split(/\s+/).filter(Boolean)
      files = rest.slice(1)
    }
    const ci = flags.has('i')
    const regexMode = flags.has('r')
    const tests = patterns.map(p => {
      if (regexMode) {
        try { return new RegExp(p, ci ? 'i' : '') } catch { return /$^/ }
      }
      return new RegExp(p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), ci ? 'i' : '')
    })
    const inputs = readInputs(ctx, files)
    if (!inputs) return 1
    const many = inputs.length > 1
    let count = 0
    for (const inp of inputs) {
      inp.lines.forEach((l, i) => {
        let hit = tests.some(t => t.test(l))
        if (flags.has('v')) hit = !hit
        if (!hit) return
        count++
        const prefix = (many && inp.name ? ctx.shell.fs.baseName(inp.name) + ':' : '') + (flags.has('n') ? `${i + 1}:` : '')
        ctx.out(prefix + l)
      })
    }
    return count ? 0 : 1
  }
}

const sort: CommandDef = {
  names: ['sort'],
  summary: 'Сортировка строк.',
  usage: 'Сортировка строк из файла или из вывода другой команды.\n\nSORT [/R] [/O файл] [файл]\n\n  /R   Обратный порядок.\n  /O   Записать результат в файл.\n\nПример: type names.txt | sort',
  run(ctx) {
    const rev = ctx.args.some(a => a.toLowerCase() === '/r')
    const oi = ctx.args.findIndex(a => a.toLowerCase() === '/o')
    const outFile = oi >= 0 ? ctx.args[oi + 1] : undefined
    const src = ctx.args.filter((a, i) => !a.startsWith('/') && !(oi >= 0 && i === oi + 1))
    const inputs = readInputs(ctx, src.slice(0, 1))
    if (!inputs) return 1
    const lines = inputs.flatMap(i => i.lines).sort((a, b) => a.localeCompare(b, 'ru', { sensitivity: 'base' }))
    if (rev) lines.reverse()
    if (outFile) { ctx.shell.fs.writeFile(ctx.shell.resolve(outFile), lines.join('\r\n') + '\r\n'); return 0 }
    for (const l of lines) ctx.out(l)
    return 0
  }
}

const more: CommandDef = {
  names: ['more'],
  summary: 'Постраничный вывод.',
  usage: 'Постраничный вывод текста.\n\nMORE [файл]\nкоманда | MORE\n\nВ тренажёре текст выводится целиком, экран и так прокручивается.',
  run(ctx) {
    const inputs = readInputs(ctx, ctx.args.filter(a => !a.startsWith('/')))
    if (!inputs) return 1
    for (const i of inputs) for (const l of i.lines) ctx.out(l)
    return 0
  }
}

export const textCommands: CommandDef[] = [find, findstr, sort, more]
