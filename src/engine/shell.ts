import { VirtualFS, FsError, join, type FsSnapshot } from './vfs'
import { parseLine, expandVars, ParseError, type SimpleCommand } from './parser'
import { msg } from './messages'
import { defaultSysState, type SysState } from './sysstate'

export type LineKind = 'out' | 'err' | 'echo'

export interface OutLine {
  text: string
  kind: LineKind
}

export interface CommandResult {
  code: number
}

export interface CommandContext {
  shell: Shell
  name: string // command name lowercased
  args: string[]
  argsRaw: string
  stdin: string | null
  out: (text: string) => void
  err: (text: string) => void
  /** Ask the user a question; the next input line goes to handler (Y/N prompts, PAUSE, SET /P). */
  ask: (prompt: string, handler: AskHandler) => void
}

export type AskHandler = (answer: string, io: { out: (t: string) => void; err: (t: string) => void }) => number | void

export interface CommandDef {
  names: string[]
  /** One-line description for HELP (Russian). */
  summary: string
  /** Text for "command /?". */
  usage: string
  run: (ctx: CommandContext) => number | void
  /** Hidden from HELP list (aliases, utilities). */
  hidden?: boolean
}

export interface ExecutedCommand {
  /** 'batch' when a .bat/.cmd file ran, 'exe' for programs */
  kind?: 'builtin' | 'batch' | 'exe'
  name: string
  args: string[]
  argsRaw: string
  code: number
  stdout: string
}

export interface RunResult {
  lines: OutLine[]
  clear: boolean
  exit: boolean
  commands: ExecutedCommand[]
  /** When set, the shell waits for an answer: show this text instead of the prompt. */
  ask?: string
  /** NOTEPAD asked the UI to open an editor for this file. */
  edit?: string
}

/** State of a running batch file. */
export interface BatchFrame {
  path: string
  args: string[]
  labels: Map<string, number>
  jump: string | null
}

export interface Process {
  pid: number
  name: string
  memKb: number
  session: 'Console' | 'Services'
  /** Program is frozen: TASKKILL needs /F */
  hung?: boolean
}

export interface ShellSnapshot {
  fs: FsSnapshot
  cwd: string
  env: Record<string, string>
  history: string[]
}

export interface ShellOptions {
  fs?: VirtualFS
  cwd?: string
  user?: string
  computer?: string
  env?: Record<string, string>
  processes?: Process[]
}

const DEFAULT_PROCESSES: Process[] = [
  { pid: 4, name: 'System', memKb: 140, session: 'Services' },
  { pid: 612, name: 'csrss.exe', memKb: 5_412, session: 'Console' },
  { pid: 812, name: 'winlogon.exe', memKb: 9_880, session: 'Console' },
  { pid: 1044, name: 'svchost.exe', memKb: 23_116, session: 'Services' },
  { pid: 2280, name: 'explorer.exe', memKb: 98_540, session: 'Console' },
  { pid: 3312, name: 'chrome.exe', memKb: 212_304, session: 'Console' },
  { pid: 3368, name: 'chrome.exe', memKb: 87_220, session: 'Console' },
  { pid: 4120, name: 'notepad.exe', memKb: 14_036, session: 'Console' },
  { pid: 5004, name: 'cmd.exe', memKb: 4_812, session: 'Console' },
  { pid: 5016, name: 'conhost.exe', memKb: 7_240, session: 'Console' }
]

export class Shell {
  fs: VirtualFS
  cwd: string
  env: Record<string, string> // keys stored uppercase
  history: string[] = []
  dirStack: string[] = []
  title = 'Командная строка'
  color = '07'
  errorlevel = 0
  echoOn = true
  user: string
  computer: string
  processes: Process[]
  pending: { prompt: string; handler: AskHandler } | null = null
  /** Stack of running batch files (GOTO, %1, EXIT /B work on the top one). */
  frames: BatchFrame[] = []
  /** Set by NOTEPAD, returned to the UI in RunResult.edit */
  editRequest: string | null = null
  /** Simulated network: ipconfig /release turns it off, /renew back on. */
  netUp = true
  /** Rights, registry, services, tasks, firewall, disks (see sysstate.ts) */
  sys: SysState = defaultSysState()
  private registry = new Map<string, CommandDef>()
  private list: CommandDef[] = []

  constructor(commands: CommandDef[], opts: ShellOptions = {}) {
    this.fs = opts.fs ?? new VirtualFS()
    this.user = opts.user ?? 'user'
    this.computer = opts.computer ?? 'DESKTOP-CMD'
    this.cwd = opts.cwd ?? 'C:\\'
    if (!this.fs.isDir(this.cwd)) this.cwd = 'C:\\'
    this.processes = structuredClone(opts.processes ?? DEFAULT_PROCESSES)
    const home = `C:\\Users\\${this.user}`
    this.env = {
      USERNAME: this.user,
      COMPUTERNAME: this.computer,
      USERPROFILE: home,
      HOMEDRIVE: 'C:',
      HOMEPATH: `\\Users\\${this.user}`,
      APPDATA: `${home}\\AppData\\Roaming`,
      LOCALAPPDATA: `${home}\\AppData\\Local`,
      TEMP: `${home}\\AppData\\Local\\Temp`,
      TMP: `${home}\\AppData\\Local\\Temp`,
      SYSTEMROOT: 'C:\\Windows',
      WINDIR: 'C:\\Windows',
      SYSTEMDRIVE: 'C:',
      PROGRAMFILES: 'C:\\Program Files',
      COMSPEC: 'C:\\Windows\\system32\\cmd.exe',
      OS: 'Windows_NT',
      PATH: 'C:\\Windows\\system32;C:\\Windows;C:\\Windows\\System32\\Wbem',
      PATHEXT: '.COM;.EXE;.BAT;.CMD;.VBS;.JS;.WS;.MSC',
      PROMPT: '$P$G',
      NUMBER_OF_PROCESSORS: '8',
      PROCESSOR_ARCHITECTURE: 'AMD64'
    }
    for (const [k, v] of Object.entries(opts.env ?? {})) this.env[k.toUpperCase()] = v
    for (const c of commands) this.register(c)
  }

  register(def: CommandDef) {
    this.list.push(def)
    for (const n of def.names) this.registry.set(n.toLowerCase(), def)
  }

  commands(): CommandDef[] {
    return this.list
  }

  findCommand(name: string): CommandDef | undefined {
    return this.registry.get(name.toLowerCase())
  }

  get prompt(): string {
    const p = this.env.PROMPT ?? '$P$G'
    return p.replace(/\$(.)/gi, (_, c: string) => {
      switch (c.toUpperCase()) {
        case 'P': return this.cwd
        case 'G': return '>'
        case 'L': return '<'
        case 'N': return this.cwd[0]
        case 'D': return formatDate(new Date())
        case 'T': return formatTime(new Date())
        case '_': return '\n'
        case 'S': return ' '
        case '$': return '$'
        default: return ''
      }
    })
  }

  getVar(name: string): string | undefined {
    const n = name.toUpperCase()
    const now = new Date()
    switch (n) {
      case 'CD': return this.cwd
      case 'DATE': return formatDate(now)
      case 'TIME': return formatTime(now, true)
      case 'ERRORLEVEL': return String(this.errorlevel)
      case 'RANDOM': return String(Math.floor(Math.random() * 32768))
    }
    return this.env[n]
  }

  /** Resolve a user path against cwd. */
  resolve(p: string): string {
    return this.fs.resolve(this.cwd, p)
  }

  /** Independent copy: used by checks that run a player's script without touching the real state. */
  clone(): Shell {
    const sh = new Shell(this.list, {
      fs: new VirtualFS(this.fs.snapshot()), cwd: this.cwd, user: this.user, computer: this.computer, processes: this.processes
    })
    sh.env = { ...this.env }
    sh.netUp = this.netUp
    sh.sys = structuredClone(this.sys)
    sh.title = this.title
    return sh
  }

  snapshot(): ShellSnapshot {
    return { fs: this.fs.snapshot(), cwd: this.cwd, env: { ...this.env }, history: [...this.history] }
  }

  restore(s: ShellSnapshot) {
    this.fs = new VirtualFS(s.fs)
    this.cwd = this.fs.isDir(s.cwd) ? s.cwd : 'C:\\'
    this.env = { ...s.env }
    this.history = [...s.history]
  }

  run(input: string): RunResult {
    if (this.pending) {
      const result: RunResult = { lines: [], clear: false, exit: false, commands: [] }
      const p = this.pending
      this.pending = null
      const out: string[] = []
      const err: string[] = []
      let code: number | void = 0
      try {
        code = p.handler(input.trim(), { out: t => out.push(t), err: t => err.push(t) })
      } catch (e) {
        if (e instanceof FsError) err.push(fsErrorText(e))
        else if (e instanceof ShellSignal && e.kind === 'exit') result.exit = true
        else throw e
      }
      // keep order: handlers write out and err interleaved rarely, so out first is fine
      for (const t of out) for (const l of t.split('\n')) result.lines.push({ text: l, kind: 'out' })
      for (const t of err) result.lines.push({ text: t, kind: 'err' })
      this.errorlevel = typeof code === 'number' ? code : err.length ? 1 : 0
      result.commands.push({ name: '<answer>', args: [input.trim()], argsRaw: input.trim(), code: this.errorlevel, stdout: out.join('\n') })
      this.finish(result)
      return result
    }
    const line = input.replace(/^\s+/, "")
    if (line) this.history.push(input)
    const result = this.execLine(line)
    this.finish(result)
    return result
  }

  private finish(result: RunResult) {
    if (this.pending) result.ask = this.pending.prompt
    if (this.editRequest) { result.edit = this.editRequest; this.editRequest = null }
  }

  /** Execute one command line without touching history. Used by RUN, batch files and IF/FOR bodies. */
  execLine(line: string): RunResult {
    const result: RunResult = { lines: [], clear: false, exit: false, commands: [] }
    // trailing spaces are kept on purpose: cmd keeps them in "set x=a " and "set /p q=Вопрос? "
    line = line.replace(/^\s+/, '').replace(/[\r\n]+$/, '')
    if (!line.trim()) return result
    // ":: comment" and "rem" are ignored entirely
    if (/^(::|rem(\s|$))/i.test(line)) return result

    const expanded = expandVars(line, n => this.getVar(n))
    let chain
    try {
      chain = parseLine(expanded, new Set(this.registry.keys()))
    } catch (e) {
      if (e instanceof ParseError) {
        result.lines.push({ text: msg.unexpected(e.token), kind: 'err' })
        this.errorlevel = 1
        return result
      }
      throw e
    }

    let lastCode = 0
    const frame = this.frames[this.frames.length - 1]
    for (const item of chain) {
      if (item.op === '&&' && lastCode !== 0) continue
      if (item.op === '||' && lastCode === 0) continue
      let stdin: string | null = null
      const cmds = item.pipeline.commands
      for (let i = 0; i < cmds.length; i++) {
        const isLast = i === cmds.length - 1
        const r = this.exec(cmds[i], stdin, !isLast, result)
        lastCode = r.code
        stdin = r.piped
        if (result.exit) return result
      }
      this.errorlevel = lastCode
      if (this.pending || frame?.jump) break
    }
    return result
  }

  private exec(sc: SimpleCommand, stdin: string | null, piped: boolean, result: RunResult): { code: number; piped: string | null } {
    const outBuf: string[] = []
    const errBuf: string[] = []
    const name = sc.name.toLowerCase()

    // input redirection
    for (const r of sc.redirects) {
      if (r.mode === 'read') {
        const abs = this.resolve(r.target)
        if (!this.fs.isFile(abs)) {
          result.lines.push({ text: msg.fileNotFound, kind: 'err' })
          return { code: 1, piped: piped ? '' : null }
        }
        stdin = this.fs.readFile(abs)
      }
    }

    let code = 0
    // Drive switch: "D:"
    if (/^[a-z]:$/i.test(sc.name) && !sc.argsRaw.trim()) {
      if (this.fs.hasDrive(sc.name[0])) this.cwd = sc.name[0].toUpperCase() + ':\\'
      else { errBuf.push(msg.noDrive); code = 1 }
    } else if (!sc.name) {
      code = 0
    } else {
      const def = this.registry.get(name)
      this.lastKind = 'builtin'
      if (!def) {
        const ext = this.runFile(sc, outBuf, errBuf)
        if (ext === null) {
          errBuf.push(msg.notRecognized(sc.name))
          code = 9009
        } else code = ext
      } else if (sc.args[0] === '/?') {
        outBuf.push(def.usage)
      } else {
        const ctx: CommandContext = {
          shell: this,
          name,
          args: sc.args,
          argsRaw: sc.argsRaw,
          stdin,
          out: t => outBuf.push(t),
          err: t => errBuf.push(t),
          ask: (prompt, handler) => { this.pending = { prompt, handler } }
        }
        try {
          const rc = def.run(ctx)
          code = typeof rc === 'number' ? rc : errBuf.length ? 1 : 0
        } catch (e) {
          if (e instanceof FsError) {
            errBuf.push(fsErrorText(e))
            code = 1
          } else if (e instanceof ShellSignal) {
            if (e.kind === 'cls') { result.clear = true; result.lines = [] }
            if (e.kind === 'exit') result.exit = true
            code = e.code
          } else {
            errBuf.push(String(e instanceof Error ? e.message : e))
            code = 1
          }
        }
      }
    }

    const stdout = outBuf.join('\n')
    result.commands.push({ kind: this.lastKind, name, args: sc.args, argsRaw: sc.argsRaw, code, stdout })

    // output redirection
    let outTarget: { path: string; append: boolean } | null = null
    let errTarget: { path: string; append: boolean } | 'out' | null = null
    for (const r of sc.redirects) {
      if (r.mode === 'write' || r.mode === 'append') {
        const t = { path: r.target, append: r.mode === 'append' }
        if (r.fd === 2) errTarget = t
        else outTarget = t
      } else if (r.mode === 'dup' && r.fd === 2 && r.target === '1') errTarget = 'out'
    }

    const writeTo = (t: { path: string; append: boolean }, text: string) => {
      if (/^nul$/i.test(t.path)) return true
      const abs = this.resolve(t.path)
      try {
        this.fs.writeFile(abs, text ? text + '\r\n' : '', t.append)
        return true
      } catch (e) {
        result.lines.push({ text: e instanceof FsError ? fsErrorText(e) : String(e), kind: 'err' })
        return false
      }
    }

    let outText = stdout
    if (errTarget === 'out' && errBuf.length) {
      outText = [stdout, ...errBuf].filter(Boolean).join('\n')
    } else if (errTarget && errTarget !== 'out') {
      writeTo(errTarget, errBuf.join('\n'))
    } else {
      for (const e of errBuf) result.lines.push({ text: e, kind: 'err' })
    }

    if (outTarget) {
      if (!writeTo(outTarget, outText)) code = 1
      return { code, piped: piped ? '' : null }
    }
    if (piped) return { code, piped: outText }
    if (outText || outBuf.length) {
      for (const l of outText.split('\n')) result.lines.push({ text: l, kind: 'out' })
    }
    return { code, piped: null }
  }

  /** Run "file.bat" or "something.exe" found in cwd or PATH. Returns null if not found. */
  private runFile(sc: SimpleCommand, out: string[], err: string[]): number | null {
    const exts = (this.env.PATHEXT ?? '.EXE;.BAT;.CMD').split(';').map(e => e.toLowerCase())
    const hasExt = /\.[a-z0-9]+$/i.test(sc.name)
    const dirs = [this.cwd, ...(this.env.PATH ?? '').split(';').filter(Boolean)]
    const candidates: string[] = []
    const isPath = /[\\/:]/.test(sc.name)
    const bases = isPath ? [this.resolve(sc.name)] : dirs.map(d => join(this.fs.resolve(this.cwd, d), sc.name))
    for (const b of bases) {
      if (hasExt) candidates.push(b)
      for (const e of exts) candidates.push(b + e)
    }
    const found = candidates.find(c => this.fs.isFile(c))
    if (!found) return null
    const lower = found.toLowerCase()
    if (lower.endsWith('.bat') || lower.endsWith('.cmd')) {
      const code = this.runBatch(found, sc.args, out, err)
      this.lastKind = 'batch'
      return code
    }
    if (lower.endsWith('.exe')) {
      this.lastKind = 'exe'
      const base = this.fs.baseName(found)
      const pid = 6000 + Math.floor(Math.random() * 3000)
      this.processes.push({ pid, name: base.toLowerCase(), memKb: 12_000, session: 'Console' })
      return 0
    }
    out.push(`(в тренажёре файл ${this.fs.baseName(found)} не запускается)`)
    return 0
  }

  private lastKind: ExecutedCommand['kind'] = 'builtin'

  /** Run a batch file: labels, GOTO, %0-%9, multi-line (blocks), pauses for SET /P and PAUSE. */
  runBatch(path: string, args: string[], out: string[], err: string[]): number {
    const raw = this.fs.readFile(path).split(/\r?\n/)
    // join multi-line ( ... ) blocks into one logical line
    const lines: string[] = []
    let acc = ''
    let depth = 0
    for (const r of raw) {
      const t = r.replace(/^\s+/, '')
      if (!acc) acc = t
      // a new line inside a block ends the previous command, like in cmd
      else if (t.trim()) acc = acc.trimEnd() + (t.startsWith(')') ? '' : acc.trimEnd().endsWith('(') ? ' ' : ' & ') + t
      for (const ch of t.replace(/"[^"]*"/g, '')) {
        if (ch === '(') depth++
        else if (ch === ')') depth = Math.max(0, depth - 1)
      }
      if (depth === 0) { lines.push(acc); acc = '' }
    }
    if (acc) lines.push(acc)
    const labels = new Map<string, number>()
    lines.forEach((l, i) => {
      const m = /^:([^:\s][^\s]*)/.exec(l)
      if (m) labels.set(m[1].toLowerCase(), i)
    })
    const frame: BatchFrame = { path, args: [this.fs.baseName(path), ...args], labels, jump: null }
    const echoBefore = this.echoOn

    const go = (pc: number, o: (t: string) => void, e: (t: string) => void): number => {
      this.frames.push(frame)
      let code = 0
      try {
        while (pc < lines.length) {
          let l = lines[pc++]
          if (!l.trim() || l.startsWith(':')) continue
          const silent = l.startsWith('@')
          if (silent) l = l.slice(1).trim()
          l = substituteArgs(l, frame.args)
          if (this.echoOn && !silent && !/^rem(\s|$)/i.test(l)) { o(''); o(this.prompt + l) }
          const r = this.execLine(l)
          for (const ln of r.lines) (ln.kind === 'err' ? e : o)(ln.text)
          code = this.errorlevel
          if (r.exit) break
          if (frame.jump) {
            const target = frame.jump.replace(/^:/, '').toLowerCase()
            frame.jump = null
            if (target === 'eof') break
            const at = labels.get(target)
            if (at === undefined) { e(`Не удается найти метку пакетного файла - ${target}`); code = 1; break }
            pc = at + 1
            continue
          }
          if (this.pending) {
            // pause the script until the user answers, then continue from the next line
            const p = this.pending
            const resumeAt = pc
            this.pending = {
              prompt: p.prompt,
              handler: (ans, io) => {
                const c = p.handler(ans, io)
                if (this.pending) return c
                return go(resumeAt, io.out, io.err)
              }
            }
            return code
          }
        }
      } finally {
        this.frames.pop()
      }
      if (!this.pending) this.echoOn = echoBefore
      return code
    }
    return go(0, t => out.push(t), t => err.push(t))
  }
}

export class ShellSignal extends Error {
  constructor(public kind: 'cls' | 'exit', public code = 0) {
    super(kind)
  }
}

export function fsErrorText(e: FsError): string {
  switch (e.code) {
    case 'NOT_FOUND': return msg.fileNotFound
    case 'PATH_NOT_FOUND': return msg.pathNotFound
    case 'BAD_NAME': return msg.badName
    case 'ACCESS': return msg.accessDenied
    case 'NOT_EMPTY': return msg.notEmpty
    case 'NO_DRIVE': return msg.noDrive
    case 'NOT_DIR': return msg.badName
    case 'NOT_FILE': return msg.accessDenied
    case 'EXISTS': return msg.dupOrNotFound
  }
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatDate(d: Date): string {
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`
}

export function formatTime(d: Date, withSeconds = false): string {
  const base = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  return withSeconds ? `${base}:${pad2(d.getSeconds())},${pad2(Math.floor(d.getMilliseconds() / 10))}` : base
}

/** Switch parser: "/s /q /a:h" -> flags {s,q}, values {a: "h"}; everything else is positional. */
export function parseSwitches(args: string[]): { flags: Set<string>; values: Map<string, string>; pos: string[] } {
  const flags = new Set<string>()
  const values = new Map<string, string>()
  const pos: string[] = []
  for (const a of args) {
    if (a.startsWith('/') && a.length > 1) {
      for (const part of a.split('/').filter(Boolean)) {
        const i = part.indexOf(':')
        if (i > 0) values.set(part.slice(0, i).toLowerCase(), part.slice(i + 1))
        else flags.add(part.toLowerCase())
      }
    } else pos.push(a)
  }
  return { flags, values, pos }
}

/** Replace %0-%9, %* and %~1 in a batch line. %% stays for FOR variables. */
export function substituteArgs(line: string, args: string[]): string {
  return line.replace(/%(~?)([0-9*])/g, (_, tilde: string, d: string) => {
    if (d === '*') return args.slice(1).join(' ')
    const v = args[Number(d)] ?? ''
    return tilde ? v.replace(/^"|"$/g, '') : v
  })
}
