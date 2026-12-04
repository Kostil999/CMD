import type { CommandDef, CommandContext } from '../shell'
import { parseSwitches } from '../shell'
import { FsError, hasWildcard, join, wildcardToRegExp, type FsNode } from '../vfs'
import { msg } from '../messages'
import { SERIAL, groupDigits, stamp, isYes, isAll, unquote } from './util'

const FREE_BYTES = 51_234_567_890

function header(ctx: CommandContext, drive: string): void {
  ctx.out(` Том в устройстве ${drive} не имеет метки.`)
  ctx.out(` Серийный номер тома: ${SERIAL}`)
}

function dirLine(n: FsNode | { name: string; type: 'dir'; mtime: number }, name: string): string {
  const left = stamp(n as FsNode)
  if (n.type === 'dir') return `${left}    <DIR>          ${name}`
  return `${left}    ${groupDigits(sizeOf(n as FsNode)).padStart(14)} ${name}`
}

function sizeOf(n: FsNode): number {
  return n.type === 'file' ? new TextEncoder().encode(n.content).length : 0
}

const dir: CommandDef = {
  names: ['dir'],
  summary: 'Вывод списка файлов и подпапок в папке.',
  usage: [
    'Вывод списка файлов и подпапок в папке.',
    '',
    'DIR [диск:][путь][имя_файла] [/A[[:]атрибуты]] [/B] [/S] [/W] [/O[[:]порядок]]',
    '',
    '  /A          Вывод файлов с указанными атрибутами: D папки, H скрытые, -D только файлы.',
    '  /B          Только имена, без заголовков и итогов.',
    '  /S          Вывод файлов из указанной папки и всех вложенных.',
    '  /W          Вывод списка в несколько столбцов.',
    '  /O          Сортировка: N по имени, S по размеру, D по дате, - обратный порядок.'
  ].join('\n'),
  run(ctx) {
    const { flags, values, pos } = parseSwitches(ctx.args)
    const fs = ctx.shell.fs
    const target = pos.length ? pos.join(' ') : '.'
    let abs = ctx.shell.resolve(target)
    let pattern: RegExp | null = null
    if (hasWildcard(fs.baseName(abs))) {
      pattern = wildcardToRegExp(fs.baseName(abs))
      abs = fs.parentOf(abs)
    } else if (fs.isFile(abs)) {
      pattern = wildcardToRegExp(fs.baseName(abs))
      abs = fs.parentOf(abs)
    }
    const bare = flags.has('b')
    const wide = flags.has('w')
    const recursive = flags.has('s')
    const attr = (values.get('a') ?? [...flags].find(f => f.startsWith('a'))?.slice(1) ?? null)
    const showAll = attr !== null
    const order = values.get('o') ?? [...flags].find(f => f.startsWith('o'))?.slice(1) ?? 'n'

    if (!fs.get(abs)) {
      if (!bare) {
        header(ctx, abs[0])
        ctx.out('')
      }
      ctx.err(fs.get(fs.parentOf(abs)) ? msg.fileNotFoundPlain : msg.pathNotFound)
      return 1
    }

    const filter = (n: FsNode) => {
      if (pattern && !pattern.test(n.name)) return false
      if (attr === null) return !n.attrs?.hidden
      if (!attr) return true
      const a = attr.toLowerCase()
      if (a.includes('-d') && n.type === 'dir') return false
      if (/(^|[^-])d/.test(a) && n.type !== 'dir') return false
      if (/(^|[^-])h/.test(a) && !n.attrs?.hidden) return false
      if (/(^|[^-])r/.test(a) && !n.attrs?.readonly) return false
      return true
    }
    const sorter = (a: FsNode, b: FsNode) => {
      const rev = order.startsWith('-') ? -1 : 1
      const key = order.replace('-', '') || 'n'
      if (key.includes('g')) {
        if (a.type !== b.type) return a.type === 'dir' ? -1 : 1
      }
      if (key.startsWith('s')) return (sizeOf(a) - sizeOf(b)) * rev
      if (key.startsWith('d')) return (a.mtime - b.mtime) * rev
      if (key.startsWith('e')) return (ext(a.name).localeCompare(ext(b.name))) * rev
      return a.name.localeCompare(b.name, 'ru', { sensitivity: 'base' }) * rev
    }

    let totalFiles = 0
    let totalBytes = 0
    let foundAny = false
    const listOne = (path: string, isFirst: boolean) => {
      const items = fs.list(path, showAll).filter(filter).sort(sorter)
      const withDots = path.length > 3 && !pattern && !bare && (!attr || !attr.includes('-d'))
      if (!items.length && !withDots) return
      foundAny = true
      if (bare) {
        for (const n of items) ctx.out(recursive ? join(path, n.name) : n.name)
        return
      }
      if (!isFirst || recursive) ctx.out('')
      ctx.out(` Содержимое папки ${path}`)
      ctx.out('')
      const dirNode = fs.get(path)!
      let files = 0
      let dirs = 0
      let bytes = 0
      if (wide) {
        const names: string[] = []
        if (withDots) { names.push('[.]', '[..]'); dirs += 2 }
        for (const n of items) {
          names.push(n.type === 'dir' ? `[${n.name}]` : n.name)
          if (n.type === 'dir') dirs++
          else { files++; bytes += sizeOf(n) }
        }
        const w = Math.min(24, Math.max(...names.map(n => n.length)) + 2)
        const cols = Math.max(1, Math.floor(60 / w))
        for (let i = 0; i < names.length; i += cols) ctx.out(names.slice(i, i + cols).map(n => n.padEnd(w)).join('').trimEnd())
      } else {
        if (withDots) {
          ctx.out(dirLine(dirNode, '.'))
          ctx.out(dirLine(fs.get(fs.parentOf(path))!, '..'))
          dirs += 2
        }
        for (const n of items) {
          ctx.out(dirLine(n, n.name))
          if (n.type === 'dir') dirs++
          else { files++; bytes += sizeOf(n) }
        }
      }
      totalFiles += files
      totalBytes += bytes
      ctx.out(`${String(files).padStart(16)} файлов ${groupDigits(bytes).padStart(14)} байт`)
      if (!recursive) ctx.out(`${String(dirs).padStart(16)} папок ${groupDigits(FREE_BYTES).padStart(15)} байт свободно`)
    }
    const walk = (path: string, first: boolean) => {
      listOne(path, first)
      if (!recursive) return
      for (const n of fs.list(path, showAll)) if (n.type === 'dir') walk(join(path, n.name), false)
    }
    if (!bare) header(ctx, abs[0])
    walk(abs, true)
    if (!foundAny) {
      if (!bare) {
        ctx.out('')
        ctx.out(` Содержимое папки ${abs}`)
        ctx.out('')
      }
      ctx.err(msg.fileNotFoundPlain)
      return 1
    }
    if (recursive && !bare) {
      ctx.out('')
      ctx.out('     Всего файлов:')
      ctx.out(`${String(totalFiles).padStart(16)} файлов ${groupDigits(totalBytes).padStart(14)} байт`)
      ctx.out(`${'0'.padStart(16)} папок ${groupDigits(FREE_BYTES).padStart(15)} байт свободно`)
    }
    return 0
  }
}

function ext(name: string): string {
  const i = name.lastIndexOf('.')
  return i > 0 ? name.slice(i + 1) : ''
}

const cd: CommandDef = {
  names: ['cd', 'chdir'],
  summary: 'Вывод имени текущей папки или переход в другую папку.',
  usage: [
    'Вывод имени либо смена текущей папки.',
    '',
    'CD [/D] [диск:][путь]',
    'CD [..]',
    '',
    '  ..   переход в родительскую папку.',
    '  \\    переход в корень диска.',
    '  /D   смена текущего диска вместе с папкой.',
    '',
    'Команда CD без параметров выводит имя текущей папки.'
  ].join('\n'),
  run(ctx) {
    let raw = ctx.argsRaw.trim()
    let switchDrive = false
    if (/^\/d(\s|$)/i.test(raw)) { switchDrive = true; raw = raw.slice(2).trim() }
    if (!raw) { ctx.out(ctx.shell.cwd); return 0 }
    const path = unquote(raw)
    if (/^[a-z]:$/i.test(path)) {
      // "cd D:" prints the current folder of that drive
      ctx.out(path.toUpperCase() + '\\')
      return 0
    }
    const abs = ctx.shell.resolve(path)
    const node = ctx.shell.fs.get(abs)
    if (!node) { ctx.err(msg.pathNotFound); return 1 }
    if (node.type !== 'dir') { ctx.err('Неверно задано имя папки.'); return 1 }
    if (abs[0].toUpperCase() !== ctx.shell.cwd[0].toUpperCase() && !switchDrive) return 0
    ctx.shell.cwd = abs
    return 0
  }
}

const md: CommandDef = {
  names: ['md', 'mkdir'],
  summary: 'Создание папки.',
  usage: [
    'Создание папки.',
    '',
    'MKDIR [диск:]путь',
    'MD [диск:]путь',
    '',
    'Промежуточные папки создаются автоматически: md a\\b\\c',
    'Несколько папок за раз: md one two three'
  ].join('\n'),
  run(ctx) {
    if (!ctx.args.length) { ctx.err(msg.syntax); return 1 }
    let code = 0
    for (const a of ctx.args) {
      const abs = ctx.shell.resolve(a)
      try {
        ctx.shell.fs.mkdir(abs)
      } catch (e) {
        if (e instanceof FsError && e.code === 'EXISTS') ctx.err(msg.exists(a))
        else if (e instanceof FsError && e.code === 'BAD_NAME') ctx.err(msg.badName)
        else throw e
        code = 1
      }
    }
    return code
  }
}

const rd: CommandDef = {
  names: ['rd', 'rmdir'],
  summary: 'Удаление папки.',
  usage: [
    'Удаление папки.',
    '',
    'RMDIR [/S] [/Q] [диск:]путь',
    'RD [/S] [/Q] [диск:]путь',
    '',
    '  /S   Удаление папки вместе со всеми файлами и подпапками.',
    '  /Q   Не спрашивать подтверждения при удалении с /S.'
  ].join('\n'),
  run(ctx) {
    const { flags, pos } = parseSwitches(ctx.args)
    if (!pos.length) { ctx.err(msg.syntax); return 1 }
    const fs = ctx.shell.fs
    const targets = pos.map(p => ({ typed: p, abs: ctx.shell.resolve(p) }))
    const doRemove = (list: typeof targets, io: { err: (t: string) => void }) => {
      let code = 0
      for (const t of list) {
        const n = fs.get(t.abs)
        if (!n) { io.err(fs.get(fs.parentOf(t.abs)) ? msg.fileNotFound : msg.pathNotFound); code = 2; continue }
        if (n.type !== 'dir') { io.err('Неверно задано имя папки.'); code = 1; continue }
        if (ctx.shell.cwd.toLowerCase() === t.abs.toLowerCase() || ctx.shell.cwd.toLowerCase().startsWith(t.abs.toLowerCase() + '\\')) {
          io.err('Процесс не может получить доступ к файлу, так как этот файл занят другим процессом.')
          code = 32
          continue
        }
        try {
          fs.remove(t.abs, flags.has('s'))
        } catch (e) {
          if (e instanceof FsError && e.code === 'NOT_EMPTY') { io.err(msg.notEmpty); code = 145; continue }
          throw e
        }
      }
      return code
    }
    if (flags.has('s') && !flags.has('q')) {
      const queue = [...targets]
      const askNext = (): number | void => {
        const t = queue.shift()
        if (!t) return 0
        ctx.ask(`${t.typed}, Вы уверены [Y(да)/N(нет)]? `, (ans, io) => {
          if (isYes(ans)) doRemove([t], io)
          return askNext()
        })
      }
      return askNext() ?? 0
    }
    return doRemove(targets, ctx)
  }
}

const type: CommandDef = {
  names: ['type'],
  summary: 'Вывод содержимого текстовых файлов.',
  usage: 'Вывод содержимого одного или нескольких текстовых файлов.\n\nTYPE [диск:][путь]имя_файла',
  run(ctx) {
    if (!ctx.args.length) { ctx.err(msg.syntax); return 1 }
    const fs = ctx.shell.fs
    let code = 0
    const many = ctx.args.length > 1 || ctx.args.some(hasWildcard)
    for (const a of ctx.args) {
      const matches = fs.glob(ctx.shell.cwd, a)
      if (!matches.length) { ctx.err(msg.fileNotFound); code = 1; continue }
      for (const m of matches) {
        const n = fs.get(m)!
        if (n.type === 'dir') { ctx.err(msg.accessDenied); code = 1; continue }
        if (many) { ctx.err(''); ctx.err(fs.baseName(m)); ctx.err(''); ctx.err('') }
        const text = n.content.replace(/\r\n/g, '\n').replace(/\n$/, '')
        ctx.out(text)
      }
    }
    return code
  }
}

/** Shared logic for COPY and MOVE: build (src, dest) pairs. */
function planTransfer(ctx: CommandContext, srcArg: string, destArg: string | undefined): { pairs: [string, string][]; error?: string } {
  const fs = ctx.shell.fs
  const sources = fs.glob(ctx.shell.cwd, srcArg).filter(p => ctx.name === 'move' || fs.isFile(p))
  if (!sources.length) {
    const abs = ctx.shell.resolve(srcArg)
    if (fs.isDir(abs) && ctx.name !== 'move') {
      // "copy folder dest" copies files inside the folder
      const inner = fs.list(abs).filter(n => n.type === 'file').map(n => join(abs, n.name))
      if (inner.length) return planFrom(ctx, inner, destArg)
    }
    return { pairs: [], error: msg.fileNotFound }
  }
  return planFrom(ctx, sources, destArg)
}

function planFrom(ctx: CommandContext, sources: string[], destArg: string | undefined): { pairs: [string, string][]; error?: string } {
  const fs = ctx.shell.fs
  const destAbs = ctx.shell.resolve(destArg ?? '.')
  const destIsDir = fs.isDir(destAbs)
  const pairs: [string, string][] = []
  if (destIsDir) {
    for (const s of sources) pairs.push([s, join(destAbs, fs.baseName(s))])
  } else if (hasWildcard(fs.baseName(destAbs))) {
    const pat = fs.baseName(destAbs)
    for (const s of sources) pairs.push([s, join(fs.parentOf(destAbs), applyPattern(fs.baseName(s), pat))])
  } else {
    if (!fs.isDir(fs.parentOf(destAbs))) return { pairs: [], error: msg.pathNotFound }
    if (sources.length > 1 && ctx.name === 'move') return { pairs: [], error: 'Невозможно переместить несколько файлов в один.' }
    // copy a*.txt one.txt would concatenate; we copy the last one, which matches what the user sees most of the time
    pairs.push([sources[sources.length - 1], destAbs])
  }
  return { pairs }
}

/** ren-style pattern: "*.bak" applied to "notes.txt" gives "notes.bak". */
export function applyPattern(name: string, pattern: string): string {
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const extn = dot > 0 ? name.slice(dot + 1) : ''
  const pdot = pattern.lastIndexOf('.')
  const pb = pdot >= 0 ? pattern.slice(0, pdot) : pattern
  const pe = pdot >= 0 ? pattern.slice(pdot + 1) : null
  const fill = (p: string, src: string) => {
    if (p === '*') return src
    let out = ''
    for (let i = 0; i < p.length; i++) {
      if (p[i] === '*') { out += src.slice(i); break }
      out += p[i] === '?' ? (src[i] ?? '') : p[i]
    }
    return out
  }
  const nb = fill(pb, base)
  if (pe === null) return nb
  const ne = fill(pe, extn)
  return ne ? `${nb}.${ne}` : nb
}

function transfer(ctx: CommandContext, kind: 'copy' | 'move'): number {
  const { flags, pos } = parseSwitches(ctx.args)
  if (!pos.length) { ctx.err(msg.syntax); return 1 }
  const fs = ctx.shell.fs
  const { pairs, error } = planTransfer(ctx, pos[0], pos[1])
  if (error) { ctx.err(error); return 1 }
  for (const [s, d] of pairs) {
    if (s.toLowerCase() === d.toLowerCase()) {
      ctx.err(msg.sameFile)
      ctx.out(kind === 'copy' ? msg.copied(0) : msg.moved(0))
      return 1
    }
  }
  const showNames = pairs.length > 1 || hasWildcard(pos[0])
  const doOne = (s: string, d: string, io: { out: (t: string) => void }) => {
    if (showNames) io.out(fs.resolve(ctx.shell.cwd, s))
    if (kind === 'copy') {
      fs.copyFile(s, d)
    } else {
      if (fs.get(d) && fs.get(d) !== fs.get(s)) fs.remove(d, true)
      fs.move(s, d)
    }
  }
  const finish = (n: number, io: { out: (t: string) => void }) => {
    io.out(kind === 'copy' ? msg.copied(n) : msg.moved(n))
    return 0
  }
  const queue = [...pairs]
  let done = 0
  let overwriteAll = flags.has('y')
  const step = (io: { out: (t: string) => void; err: (t: string) => void }): number | void => {
    while (queue.length) {
      const [s, d] = queue[0]
      if (fs.get(d) && !overwriteAll) {
        ctx.ask(msg.overwrite(d) + ' ', (ans, io2) => {
          queue.shift()
          if (isAll(ans)) overwriteAll = true
          if (isYes(ans)) { doOne(s, d, io2); done++ }
          return step(io2)
        })
        return
      }
      queue.shift()
      doOne(s, d, io)
      done++
    }
    return finish(done, io)
  }
  return step(ctx) ?? 0
}

const copy: CommandDef = {
  names: ['copy'],
  summary: 'Копирование одного или нескольких файлов.',
  usage: [
    'Копирование одного или нескольких файлов в другое место.',
    '',
    'COPY [/Y] источник [назначение]',
    '',
    '  источник     Файл или файлы для копирования, можно с * и ?.',
    '  назначение   Папка и/или новое имя файла.',
    '  /Y           Заменять существующие файлы без вопроса.'
  ].join('\n'),
  run: ctx => transfer(ctx, 'copy')
}

const move: CommandDef = {
  names: ['move'],
  summary: 'Перемещение файлов и переименование файлов и папок.',
  usage: [
    'Перемещение файлов и переименование файлов и папок.',
    '',
    'MOVE [/Y] [диск:][путь]имя_файла назначение',
    'MOVE [диск:][путь]папка новое_имя_папки',
    '',
    '  /Y   Заменять существующие файлы без вопроса.'
  ].join('\n'),
  run: ctx => transfer(ctx, 'move')
}

const ren: CommandDef = {
  names: ['ren', 'rename'],
  summary: 'Переименование файлов и папок.',
  usage: [
    'Переименование одного или нескольких файлов.',
    '',
    'RENAME [диск:][путь]имя_файла1 имя_файла2',
    'REN [диск:][путь]имя_файла1 имя_файла2',
    '',
    'Для второго имени нельзя указать другой диск или путь.',
    'Шаблоны работают: ren *.txt *.bak'
  ].join('\n'),
  run(ctx) {
    if (ctx.args.length !== 2) { ctx.err(msg.syntax); return 1 }
    const [from, to] = ctx.args
    if (/[\\/:]/.test(to)) { ctx.err(msg.syntax); return 1 }
    const fs = ctx.shell.fs
    const sources = fs.glob(ctx.shell.cwd, from)
    if (!sources.length) { ctx.err(msg.fileNotFound); return 1 }
    let code = 0
    for (const s of sources) {
      const newName = hasWildcard(to) ? applyPattern(fs.baseName(s), to) : to
      const dest = join(fs.parentOf(s), newName)
      try {
        if (fs.get(dest) && dest.toLowerCase() !== s.toLowerCase()) throw new FsError('EXISTS')
        fs.move(s, dest)
      } catch (e) {
        if (e instanceof FsError && e.code === 'EXISTS') { ctx.err(msg.dupOrNotFound); code = 1; continue }
        throw e
      }
    }
    return code
  }
}

const del: CommandDef = {
  names: ['del', 'erase'],
  summary: 'Удаление одного или нескольких файлов.',
  usage: [
    'Удаление одного или нескольких файлов.',
    '',
    'DEL [/P] [/F] [/S] [/Q] имена',
    'ERASE [/P] [/F] [/S] [/Q] имена',
    '',
    '  имена   Файлы или папки (из папки удаляются все файлы). Можно с * и ?.',
    '  /F      Удалять и файлы только для чтения.',
    '  /S      Удалять подходящие файлы во всех подпапках.',
    '  /Q      Не спрашивать подтверждения при удалении по шаблону.',
    '',
    'Важно: DEL удаляет только файлы, папки удаляет RD.'
  ].join('\n'),
  run(ctx) {
    const { flags, pos } = parseSwitches(ctx.args)
    if (!pos.length) { ctx.err(msg.needParam); return 1 }
    const fs = ctx.shell.fs
    let code = 0
    const jobs: { files: string[]; confirm: string | null }[] = []
    for (const p of pos) {
      const abs = ctx.shell.resolve(p)
      let files: string[] = []
      let confirm: string | null = null
      if (flags.has('s')) {
        const base = hasWildcard(fs.baseName(abs)) || fs.isFile(abs) ? fs.parentOf(abs) : abs
        const re = wildcardToRegExp(base === abs ? '*' : fs.baseName(abs))
        const walk = (d: string) => {
          for (const n of fs.list(d, true)) {
            const full = join(d, n.name)
            if (n.type === 'dir') walk(full)
            else if (re.test(n.name)) { files.push(full) }
          }
        }
        if (fs.isDir(base)) walk(base)
        for (const f of files) ctx.out(`Удален файл - ${f}`)
      } else if (fs.isDir(abs)) {
        files = fs.list(abs).filter(n => n.type === 'file').map(n => join(abs, n.name))
        confirm = `${abs}\\*, Вы уверены [Y(да)/N(нет)]? `
      } else {
        files = fs.glob(ctx.shell.cwd, p).filter(f => fs.isFile(f))
        const bn = fs.baseName(abs)
        if (bn === '*' || bn === '*.*') confirm = `${fs.parentOf(abs)}\\*, Вы уверены [Y(да)/N(нет)]? `
        if (!files.length) {
          ctx.err(fs.isDir(fs.parentOf(abs)) ? msg.fileNotFoundNamed(abs) : msg.pathNotFound)
          code = 1
          continue
        }
      }
      if (flags.has('q')) confirm = null
      jobs.push({ files, confirm })
    }
    const remove = (files: string[], io: { err: (t: string) => void }) => {
      for (const f of files) {
        const n = fs.get(f)
        if (n?.attrs?.readonly && !flags.has('f')) { io.err(`${f}\nОтказано в доступе - ${fs.baseName(f)}`); code = 1; continue }
        if (n?.attrs?.readonly) n.attrs.readonly = false
        fs.remove(f)
      }
    }
    const next = (io: { err: (t: string) => void }): number | void => {
      while (jobs.length) {
        const job = jobs.shift()!
        if (job.confirm) {
          ctx.ask(job.confirm, (ans, io2) => {
            if (isYes(ans)) remove(job.files, io2)
            return next(io2)
          })
          return
        }
        remove(job.files, io)
      }
      return code
    }
    return next(ctx) ?? code
  }
}

const tree: CommandDef = {
  names: ['tree'],
  summary: 'Графическое отображение структуры папок.',
  usage: [
    'Графическое отображение структуры папок диска или папки.',
    '',
    'TREE [диск:][путь] [/F] [/A]',
    '',
    '  /F   Показывать файлы в каждой папке.',
    '  /A   Рисовать линии обычными символами ASCII.'
  ].join('\n'),
  run(ctx) {
    const { flags, pos } = parseSwitches(ctx.args)
    const fs = ctx.shell.fs
    const abs = ctx.shell.resolve(pos[0] ?? '.')
    if (!fs.isDir(abs)) { ctx.err(`Неверный путь - ${pos[0] ?? abs}`); return 1 }
    const ascii = flags.has('a')
    const showFiles = flags.has('f')
    const [branch, last, pipe, blank] = ascii ? ['+---', '\\---', '|   ', '    '] : ['├───', '└───', '│   ', '    ']
    ctx.out('Структура папок')
    ctx.out(`Серийный номер тома: ${SERIAL}`)
    ctx.out(abs.toUpperCase())
    let anyDirs = false
    const walk = (path: string, prefix: string) => {
      const items = fs.list(path)
      const dirs = items.filter(n => n.type === 'dir')
      if (showFiles) {
        const files = items.filter(n => n.type === 'file')
        for (const f of files) ctx.out(prefix + (dirs.length ? pipe : blank) + f.name)
        if (files.length) ctx.out((prefix + (dirs.length ? pipe : '')).trimEnd())
      }
      dirs.forEach((d, i) => {
        anyDirs = true
        const isLast = i === dirs.length - 1
        ctx.out(prefix + (isLast ? last : branch) + d.name)
        walk(join(path, d.name), prefix + (isLast ? blank : pipe))
      })
    }
    walk(abs, '')
    if (!anyDirs) ctx.out('Подпапки отсутствуют')
    return 0
  }
}

const attrib: CommandDef = {
  names: ['attrib'],
  summary: 'Отображение и изменение атрибутов файлов.',
  usage: [
    'Отображение и изменение атрибутов файлов.',
    '',
    'ATTRIB [+R | -R] [+H | -H] [+S | -S] [диск:][путь][имя_файла]',
    '',
    '  +   Установка атрибута.     -   Снятие атрибута.',
    '  R   Только для чтения.      H   Скрытый.      S   Системный.'
  ].join('\n'),
  run(ctx) {
    const fs = ctx.shell.fs
    const changes: [string, boolean][] = []
    const names: string[] = []
    for (const a of ctx.args) {
      const m = /^([+-])([rhsa])$/i.exec(a)
      if (m) changes.push([m[2].toLowerCase(), m[1] === '+'])
      else if (!a.startsWith('/')) names.push(a)
    }
    const targets = names.length ? names.flatMap(n => fs.glob(ctx.shell.cwd, n, true)) : fs.list(ctx.shell.cwd, true).filter(n => n.type === 'file').map(n => join(ctx.shell.cwd, n.name))
    if (!targets.length) { ctx.err(msg.fileNotFoundNamed(ctx.shell.resolve(names[0] ?? '.'))); return 1 }
    for (const t of targets) {
      const n = fs.get(t)!
      if (changes.length) {
        n.attrs = n.attrs ?? {}
        for (const [k, v] of changes) {
          if (k === 'r') n.attrs.readonly = v
          if (k === 'h') n.attrs.hidden = v
          if (k === 's') n.attrs.system = v
        }
      } else {
        const A = n.type === 'file' ? 'A' : ' '
        const S = n.attrs?.system ? 'S' : ' '
        const H = n.attrs?.hidden ? 'H' : ' '
        const R = n.attrs?.readonly ? 'R' : ' '
        ctx.out(`${A}    ${S}${H}${R}         ${t}`)
      }
    }
    return 0
  }
}

const xcopy: CommandDef = {
  names: ['xcopy'],
  summary: 'Копирование файлов и деревьев папок.',
  usage: [
    'Копирование файлов и деревьев папок.',
    '',
    'XCOPY источник [назначение] [/S] [/E] [/I] [/Y] [/Q]',
    '',
    '  /S   Копировать папки и подпапки, кроме пустых.',
    '  /E   Копировать все подпапки, включая пустые.',
    '  /I   Если назначения нет и файлов несколько, считать назначение папкой.',
    '  /Y   Заменять существующие файлы без вопроса.',
    '  /Q   Не выводить имена копируемых файлов.'
  ].join('\n'),
  run(ctx) {
    const { flags, pos } = parseSwitches(ctx.args)
    if (!pos.length) { ctx.err('Неверное число параметров'); return 4 }
    const fs = ctx.shell.fs
    const srcAbs = ctx.shell.resolve(pos[0])
    const destAbs = ctx.shell.resolve(pos[1] ?? '.')
    const deep = flags.has('s') || flags.has('e')
    const keepEmpty = flags.has('e')
    let baseDir: string
    let re: RegExp
    if (fs.isDir(srcAbs)) { baseDir = srcAbs; re = /^.*$/ }
    else { baseDir = fs.parentOf(srcAbs); re = wildcardToRegExp(fs.baseName(srcAbs)) }
    if (!fs.isDir(baseDir) || (!fs.isDir(srcAbs) && !fs.glob(ctx.shell.cwd, pos[0]).length && !deep)) {
      ctx.err(`Файл не найден - ${fs.baseName(srcAbs)}`)
      ctx.out('Скопировано файлов: 0.')
      return 1
    }
    const files: [string, string][] = []
    const dirs: string[] = []
    const walk = (from: string, to: string, level: number) => {
      for (const n of fs.list(from)) {
        const s = join(from, n.name)
        const d = join(to, n.name)
        if (n.type === 'file' && re.test(n.name)) files.push([s, d])
        else if (n.type === 'dir' && deep) {
          if (keepEmpty) dirs.push(d)
          walk(s, d, level + 1)
        }
      }
    }
    walk(baseDir, destAbs, 0)
    if (!fs.isDir(destAbs) && fs.get(destAbs)) { ctx.err(msg.accessDenied); return 4 }
    if (!fs.isDir(destAbs)) fs.mkdir(destAbs)
    for (const d of dirs) if (!fs.isDir(d)) fs.mkdir(d)
    let n = 0
    for (const [s, d] of files) {
      if (!fs.isDir(fs.parentOf(d))) fs.mkdir(fs.parentOf(d))
      if (!flags.has('q')) ctx.out(s)
      fs.copyFile(s, d)
      n++
    }
    ctx.out(`Скопировано файлов: ${n}.`)
    return 0
  }
}

export const fileCommands: CommandDef[] = [dir, cd, md, rd, type, copy, move, ren, del, tree, attrib, xcopy]
