import type { CommandDef, CommandContext, Shell } from '../shell'
import { ShellSignal } from '../shell'
import { matchParen } from '../parser'
import { hasWildcard, join, wildcardToRegExp } from '../vfs'
import { msg } from '../messages'

/** Run a nested command line (IF/FOR body) and pass its output to the caller. */
function runBody(ctx: CommandContext, body: string): number {
  const r = ctx.shell.execLine(body)
  for (const l of r.lines) (l.kind === 'err' ? ctx.err : ctx.out)(l.text)
  if (r.exit) throw new ShellSignal('exit', ctx.shell.errorlevel)
  return ctx.shell.errorlevel
}

/** Read one token: quoted string kept with quotes, otherwise up to whitespace or "==". */
function readToken(s: string, i: number): [string, number] {
  while (i < s.length && /\s/.test(s[i])) i++
  let t = ''
  if (s[i] === '"') {
    const end = s.indexOf('"', i + 1)
    const stop = end < 0 ? s.length : end + 1
    t = s.slice(i, stop)
    i = stop
    // "a"b continues the token
    while (i < s.length && !/\s/.test(s[i]) && !s.startsWith('==', i)) t += s[i++]
    return [t, i]
  }
  while (i < s.length && !/\s/.test(s[i]) && !s.startsWith('==', i)) t += s[i++]
  return [t, i]
}

const OPS: Record<string, (a: string, b: string, ci: boolean) => boolean> = {
  EQU: (a, b, ci) => cmp(a, b, ci) === 0,
  NEQ: (a, b, ci) => cmp(a, b, ci) !== 0,
  LSS: (a, b, ci) => cmp(a, b, ci) < 0,
  LEQ: (a, b, ci) => cmp(a, b, ci) <= 0,
  GTR: (a, b, ci) => cmp(a, b, ci) > 0,
  GEQ: (a, b, ci) => cmp(a, b, ci) >= 0
}

function cmp(a: string, b: string, ci: boolean): number {
  if (/^-?\d+$/.test(a) && /^-?\d+$/.test(b)) return Number(a) - Number(b)
  const x = ci ? a.toLowerCase() : a
  const y = ci ? b.toLowerCase() : b
  return x < y ? -1 : x > y ? 1 : 0
}

/** Split "body" or "(body) else (other)" into the two branches. */
function branches(rest: string): { yes: string; no: string | null } | null {
  rest = rest.trim()
  if (!rest) return null
  if (rest.startsWith('(')) {
    const end = matchParen(rest, 0)
    if (end < 0) return null
    const yes = rest.slice(1, end)
    const after = rest.slice(end + 1).trim()
    const m = /^else\b\s*/i.exec(after)
    if (!m) return { yes, no: null }
    let other = after.slice(m[0].length).trim()
    if (other.startsWith('(')) {
      const e2 = matchParen(other, 0)
      if (e2 < 0) return null
      other = other.slice(1, e2)
    }
    return { yes, no: other }
  }
  return { yes: rest, no: null }
}

const ifCmd: CommandDef = {
  names: ['if'],
  summary: 'Выполнение команды по условию.',
  usage: [
    'Выполнение команды по условию.',
    '',
    'IF [NOT] EXIST имя_файла команда',
    'IF [/I] [NOT] строка1==строка2 команда',
    'IF [NOT] DEFINED переменная команда',
    'IF [NOT] ERRORLEVEL число команда',
    'IF [/I] значение1 оператор значение2 команда',
    '',
    '  NOT       Обратное условие: команда выполнится, если условие ложно.',
    '  /I        Сравнивать строки без учета регистра.',
    '  оператор  EQU равно, NEQ не равно, LSS меньше, LEQ меньше или равно,',
    '            GTR больше, GEQ больше или равно.',
    '',
    'Ветка ELSE пишется на той же строке после скобок:',
    '  IF EXIST file.txt (echo есть) ELSE (echo нет)',
    '',
    'Строки удобно брать в кавычки: IF "%name%"=="Вася" echo Привет'
  ].join('\n'),
  run(ctx) {
    const s = ctx.argsRaw
    let i = 0
    let ci = false
    let not = false
    let [tok, j] = readToken(s, i)
    if (tok.toLowerCase() === '/i') { ci = true; i = j;[tok, j] = readToken(s, i) }
    if (tok.toLowerCase() === 'not') { not = true; i = j;[tok, j] = readToken(s, i) }
    if (!tok) { ctx.err(msg.syntax); return 255 }
    let cond: boolean
    const kw = tok.toLowerCase()
    if (kw === 'exist' || kw === 'defined' || kw === 'errorlevel') {
      const [arg, k] = readToken(s, j)
      if (!arg) { ctx.err(msg.syntax); return 255 }
      if (kw === 'exist') {
        const p = arg.replace(/^"|"$/g, '')
        cond = hasWildcard(p) ? ctx.shell.fs.glob(ctx.shell.cwd, p, true).length > 0 : !!ctx.shell.fs.get(ctx.shell.resolve(p))
      } else if (kw === 'defined') cond = ctx.shell.getVar(arg) !== undefined
      else cond = ctx.shell.errorlevel >= Number(arg)
      i = k
    } else {
      const a = tok
      let k = j
      while (k < s.length && /\s/.test(s[k])) k++
      let b: string
      if (s.startsWith('==', k)) {
        ;[b, k] = readToken(s, k + 2)
        cond = ci ? a.toLowerCase() === b.toLowerCase() : a === b
      } else {
        const [op, k2] = readToken(s, k)
        const f = OPS[op.toUpperCase()]
        if (!f) { ctx.err(msg.unexpected(op || tok)); return 255 }
        ;[b, k] = readToken(s, k2)
        cond = f(a.replace(/^"|"$/g, ''), b.replace(/^"|"$/g, ''), ci)
      }
      if (!b) { ctx.err(msg.syntax); return 255 }
      i = k
    }
    if (not) cond = !cond
    const br = branches(s.slice(i))
    if (!br) { ctx.err(msg.syntax); return 255 }
    const body = cond ? br.yes : br.no
    if (body === null || !body.trim()) return ctx.shell.errorlevel
    return runBody(ctx, body)
  }
}

/** %~nI style modifiers for FOR values. */
function modify(value: string, mods: string, shell: Shell): string {
  const v = value.replace(/^"|"$/g, '')
  if (!mods) return v
  const abs = shell.resolve(v)
  const base = shell.fs.baseName(abs)
  const dot = base.lastIndexOf('.')
  const parts: Record<string, string> = {
    f: abs,
    d: abs.slice(0, 2),
    p: shell.fs.parentOf(abs).slice(2).replace(/\\?$/, '\\'),
    n: dot > 0 ? base.slice(0, dot) : base,
    x: dot > 0 ? base.slice(dot) : '',
    z: (() => { const n = shell.fs.get(abs); return n?.type === 'file' ? String(shell.fs.size(n)) : '' })()
  }
  if (mods === 'z') return parts.z
  if (mods.includes('f')) return abs
  return [...mods].map(m => parts[m] ?? '').join('')
}

function substitute(body: string, letter: string, value: string, shell: Shell): string {
  const re = new RegExp(`%%?~([fdpnxz]*)${letter}|%%?${letter}`, 'g')
  return body.replace(re, (whole, mods: string | undefined) => {
    if (whole.includes('~')) return modify(value, mods ?? '', shell)
    return value
  })
}

function parseFOptions(o: string): { tokens: number[]; star: boolean; delims: string; skip: number; eol: string } {
  const res = { tokens: [1], star: false, delims: ' \t', skip: 0, eol: ';' }
  const t = /tokens=([^\s]+)/i.exec(o)
  if (t) {
    const list: number[] = []
    for (const part of t[1].split(',')) {
      if (part === '*') { res.star = true; continue }
      const star = part.endsWith('*')
      const p = part.replace('*', '')
      const r = /^(\d+)-(\d+)$/.exec(p)
      if (r) for (let n = +r[1]; n <= +r[2]; n++) list.push(n)
      else if (p) list.push(+p)
      if (star) res.star = true
    }
    res.tokens = list
  }
  const d = /delims=(.*?)(?=\s+(?:tokens|skip|eol|usebackq)=|$)/i.exec(o)
  if (d) res.delims = d[1]
  const sk = /skip=(\d+)/i.exec(o)
  if (sk) res.skip = +sk[1]
  const e = /eol=(.)/i.exec(o)
  if (e) res.eol = e[1]
  return res
}

const forCmd: CommandDef = {
  names: ['for'],
  summary: 'Повторение команды для набора файлов, чисел или строк.',
  usage: [
    'Выполнение команды для каждого элемента набора.',
    '',
    'FOR %переменная IN (набор) DO команда',
    'FOR /L %переменная IN (начало,шаг,конец) DO команда',
    'FOR /D %переменная IN (набор) DO команда',
    'FOR /R [путь] %переменная IN (набор) DO команда',
    'FOR /F ["параметры"] %переменная IN (файл | "строка" | \'команда\') DO команда',
    '',
    '  %переменная  Одна буква: %i. В пакетном файле пишется с двумя знаками: %%i.',
    '  набор        Файлы и шаблоны (*.txt) или просто слова через пробел.',
    '  /L           Числа от начала до конца с шагом: (1,1,5) дает 1 2 3 4 5.',
    '  /D           Только папки.',
    '  /R           Файлы во всех вложенных папках.',
    '  /F           Разбор строк: tokens=1,2 delims=, skip=1',
    '',
    'Модификаторы: %~ni имя без расширения, %~xi расширение, %~fi полный путь.',
    'Чтобы cmd не повторял каждую команду, поставь @ перед ней: do @echo %i'
  ].join('\n'),
  run(ctx) {
    const s = ctx.argsRaw.trim()
    let i = 0
    const sw = new Set<string>()
    let fopts = ''
    let rootPath: string | null = null
    for (;;) {
      const m = /^\/([dlrf])\s*/i.exec(s.slice(i))
      if (!m) break
      const k = m[1].toLowerCase()
      sw.add(k)
      i += m[0].length
      if (k === 'f') {
        const q = /^"([^"]*)"\s*/.exec(s.slice(i))
        if (q) { fopts = q[1]; i += q[0].length }
      }
      if (k === 'r') {
        const q = /^("[^"]*"|[^%\s]\S*)\s+/.exec(s.slice(i))
        if (q) { rootPath = q[1].replace(/^"|"$/g, ''); i += q[0].length }
      }
    }
    const head = /^(%%?)([a-zA-Z])\s+in\s*\(/i.exec(s.slice(i))
    if (!head) { ctx.err(`Непредвиденное появление: ${s.slice(i).split(/\s/)[0] || 'FOR'}.`); return 255 }
    const letter = head[2]
    const open = i + head[0].length - 1
    const close = matchParen(s, open)
    if (close < 0) { ctx.err(msg.syntax); return 255 }
    const set = s.slice(open + 1, close).trim()
    const doM = /^\s*do\s+/i.exec(s.slice(close + 1))
    if (!doM) { ctx.err('Непредвиденное появление: ' + (s.slice(close + 1).trim().split(/\s/)[0] || ')') + '.'); return 255 }
    let body = s.slice(close + 1 + doM[0].length)
    if (body.startsWith('(')) {
      const e = matchParen(body, 0)
      if (e > 0) body = body.slice(1, e)
    }
    const sh = ctx.shell
    const fs = sh.fs
    const values: string[][] = [] // each item: values for letter, letter+1, ...

    if (sw.has('l')) {
      const [a, b, c] = set.split(/[\s,]+/).map(Number)
      const start = a || 0
      const step = b || 0
      const end = c ?? 0
      if (step > 0) for (let n = start; n <= end && values.length < 1000; n += step) values.push([String(n)])
      else if (step < 0) for (let n = start; n >= end && values.length < 1000; n += step) values.push([String(n)])
    } else if (sw.has('f')) {
      const o = parseFOptions(fopts)
      let text = ''
      if (/^'.*'$/.test(set)) {
        const r = sh.execLine(set.slice(1, -1))
        text = r.lines.filter(l => l.kind === 'out').map(l => l.text).join('\n')
      } else if (/^".*"$/.test(set)) {
        text = set.slice(1, -1)
      } else {
        for (const f of set.split(/\s+/)) {
          const abs = sh.resolve(f)
          if (!fs.isFile(abs)) { ctx.err(`Не удается найти файл ${f}.`); return 1 }
          text += fs.readFile(abs) + '\n'
        }
      }
      let lines = text.split(/\r?\n/).filter(l => l.trim() !== '')
      lines = lines.slice(o.skip).filter(l => !o.eol || !l.startsWith(o.eol))
      for (const l of lines) {
        const parts = o.delims ? l.split(new RegExp(`[${o.delims.replace(/[\]\\^-]/g, '\\$&')}]+`)).filter(x => x !== '') : [l]
        const picked = o.tokens.map(n => parts[n - 1] ?? '')
        if (o.star) {
          const last = o.tokens.length ? Math.max(...o.tokens) : 0
          picked.push(parts.slice(last).join(o.delims[0] ?? ' '))
        }
        if (picked.some(Boolean)) values.push(picked)
      }
    } else {
      const items = set.match(/"[^"]*"|[^\s,;]+/g) ?? []
      const walkDirs = (dir: string, out: string[]) => {
        out.push(dir)
        for (const n of fs.list(dir)) if (n.type === 'dir') walkDirs(join(dir, n.name), out)
      }
      const dirs = sw.has('r') ? (() => { const out: string[] = []; walkDirs(sh.resolve(rootPath ?? '.'), out); return out })() : [null]
      for (const d of dirs) {
        for (const it of items) {
          const clean = it.replace(/^"|"$/g, '')
          if (!hasWildcard(clean)) {
            if (sw.has('d')) continue
            values.push([d ? join(d, clean) : it])
            continue
          }
          const base = d ? join(d, clean) : clean
          const abs = sh.resolve(base)
          const parent = fs.parentOf(abs)
          if (!fs.isDir(parent)) continue
          const re = wildcardToRegExp(fs.baseName(abs))
          for (const n of fs.list(parent)) {
            if (!re.test(n.name)) continue
            if (sw.has('d') ? n.type !== 'dir' : n.type !== 'file') continue
            const typedPrefix = d ? parent : clean.includes('\\') ? clean.slice(0, clean.lastIndexOf('\\') + 1) : ''
            values.push([d ? join(parent, n.name) : typedPrefix + n.name])
          }
        }
      }
    }

    let code = 0
    for (const vals of values) {
      let line = body
      vals.forEach((v, k) => {
        const l = String.fromCharCode(letter.charCodeAt(0) + k)
        line = substitute(line, l, v, sh)
      })
      const silent = line.trim().startsWith('@')
      if (sh.echoOn && !silent && sh.frames.length === 0) { ctx.out(''); ctx.out(sh.prompt + line.trim()) }
      code = runBody(ctx, silent ? line.trim().slice(1) : line)
      if (sh.frames[sh.frames.length - 1]?.jump) break
    }
    return code
  }
}

const gotoCmd: CommandDef = {
  names: ['goto'],
  summary: 'Переход к метке в пакетном файле.',
  usage: [
    'Переход к строке с меткой в пакетном файле.',
    '',
    'GOTO метка',
    '',
    'Метка пишется в отдельной строке с двоеточием: :начало',
    'GOTO :EOF сразу завершает пакетный файл.'
  ].join('\n'),
  run(ctx) {
    const f = ctx.shell.frames[ctx.shell.frames.length - 1]
    const label = (ctx.args[0] ?? '').replace(/^:/, '')
    if (!label) { ctx.err('Не задана метка для перехода.'); return 1 }
    if (!f) { ctx.err('Недопустимая попытка вызова пакетной метки вне пакетного сценария.'); return 1 }
    f.jump = label
    return 0
  }
}

const call: CommandDef = {
  names: ['call'],
  summary: 'Вызов одного пакетного файла из другого.',
  usage: 'Вызов одного пакетного файла из другого с возвратом обратно.\n\nCALL файл.bat [параметры]',
  run(ctx) {
    if (!ctx.argsRaw.trim()) return 0
    return runBody(ctx, ctx.argsRaw)
  }
}

const exit: CommandDef = {
  names: ['exit'],
  summary: 'Выход из командной строки или из пакетного файла.',
  usage: 'Завершение работы CMD.EXE или пакетного файла.\n\nEXIT [/B] [код_выхода]\n\n  /B   Выйти только из текущего пакетного файла, а не из cmd.\n  код_выхода  Число, которое попадет в ERRORLEVEL.',
  run(ctx) {
    const code = parseInt(ctx.args.find(a => /^-?\d+$/.test(a)) ?? '0', 10)
    const f = ctx.shell.frames[ctx.shell.frames.length - 1]
    if (f) { f.jump = 'eof'; return code }
    throw new ShellSignal('exit', code)
  }
}

const timeout: CommandDef = {
  names: ['timeout'],
  summary: 'Пауза на заданное число секунд.',
  usage: 'Ожидание заданного времени.\n\nTIMEOUT /T секунды [/NOBREAK]\n\nВ тренажёре пауза не тянется, но сообщение выводится как в Windows.',
  run(ctx) {
    const i = ctx.args.findIndex(a => a.toLowerCase() === '/t')
    const n = parseInt(ctx.args[i + 1] ?? ctx.args[0] ?? '', 10)
    if (Number.isNaN(n)) { ctx.err('ОШИБКА: Неверный синтаксис. Значение по умолчанию для параметра /T не допускается.'); return 1 }
    ctx.out('')
    ctx.out(`Ожидание 0 сек., нажмите клавишу для продолжения ...`)
    return 0
  }
}

const notepad: CommandDef = {
  names: ['notepad'],
  summary: 'Открыть файл в Блокноте.',
  usage: 'Открытие текстового файла в Блокноте.\n\nNOTEPAD [файл]\n\nЕсли файла нет, он будет создан при сохранении. Удобно писать bat-скрипты.',
  run(ctx) {
    const name = ctx.argsRaw.trim().replace(/^"|"$/g, '') || 'Безымянный.txt'
    const abs = ctx.shell.resolve(name)
    if (ctx.shell.fs.isDir(abs)) { ctx.err(msg.accessDenied); return 1 }
    if (!ctx.shell.fs.isDir(ctx.shell.fs.parentOf(abs))) { ctx.err(msg.pathNotFound); return 1 }
    ctx.shell.editRequest = abs
    return 0
  }
}

export const flowCommands: CommandDef[] = [ifCmd, forCmd, gotoCmd, call, exit, timeout, notepad]
