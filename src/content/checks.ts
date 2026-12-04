// Small helpers to write lesson checks readably.
import type { Check, CheckCtx } from './types'

export const HOME = 'C:\\Users\\user'

const eq = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** The last line ran this command (any arguments), successfully. */
export const ran = (name: string, ok = true): Check => c =>
  c.last.some(x => x.name === name.toLowerCase() && (!ok || x.code === 0))

/** The last line ran this command and its raw arguments match. */
export const ranWith = (name: string, args: RegExp, ok = true): Check => c =>
  c.last.some(x => x.name === name.toLowerCase() && args.test(x.argsRaw.trim()) && (!ok || x.code === 0))

/** Command used at least once since the step started. */
export const used = (name: string): Check => c => c.all.some(x => x.name === name.toLowerCase())

export const cwdIs = (path: string): Check => c => eq(c.shell.cwd, path)

export const exists = (path: string): Check => c => !!c.shell.fs.get(path)
export const missing = (path: string): Check => c => !c.shell.fs.get(path)
export const isDir = (path: string): Check => c => c.shell.fs.isDir(path)
export const isFile = (path: string): Check => c => c.shell.fs.isFile(path)

export const fileHas = (path: string, re: RegExp): Check => c => {
  const n = c.shell.fs.get(path)
  return n?.type === 'file' && re.test(n.content)
}

export const outputHas = (re: RegExp): Check => c => c.result.lines.some(l => l.kind === 'out' && re.test(l.text))

export const lineMatches = (re: RegExp): Check => c => re.test(c.line.trim())

export const all = (...checks: Check[]): Check => c => checks.every(f => f(c))
export const any = (...checks: Check[]): Check => c => checks.some(f => f(c))

/** Files in a folder matching a test. */
export const filesIn = (dir: string, c: CheckCtx): string[] =>
  c.shell.fs.isDir(dir) ? c.shell.fs.list(dir, true).filter(n => n.type === 'file').map(n => n.name) : []

/** Run a player's script in a copy of the system (the real state is not touched).
 *  answers go to SET /P and PAUSE in order. Returns the copy and everything printed. */
export function runScript(c: CheckCtx, command: string, answers: string[] = []): { shell: import('../engine').Shell; out: string; err: string } | null {
  const sh = c.shell.clone()
  const out: string[] = []
  const err: string[] = []
  const take = (r: import('../engine').RunResult) => { for (const l of r.lines) (l.kind === 'err' ? err : out).push(l.text) }
  let r = sh.run(command)
  take(r)
  let guard = 0
  while (r.ask && guard++ < 20) {
    r = sh.run(answers.shift() ?? '')
    take(r)
  }
  if (!r.commands.length && !out.length && !err.length) return null
  return { shell: sh, out: out.join('\n'), err: err.join('\n') }
}

/** A batch file exists and contains text matching re. */
export const scriptHas = (path: string, re: RegExp): Check => fileHas(path, re)

/** The last line ran a batch file. */
export const ranBatch: Check = c => c.last.some(x => x.kind === 'batch')
