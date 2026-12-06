// Command line parsing close to how cmd.exe does it:
// 1) %VAR% expansion, 2) split by & && || |, 3) redirections, 4) command name + arguments.

export type ChainOp = '&' | '&&' | '||'

export interface Redirect {
  fd: 1 | 2 | 0
  mode: 'write' | 'append' | 'read' | 'dup'
  target: string // file path, or "1"/"2" for dup
}

export interface SimpleCommand {
  name: string // as typed, without quotes
  argsRaw: string // everything after the name, redirections removed, leading whitespace removed
  args: string[] // argsRaw tokenized, quotes removed
  redirects: Redirect[]
  text: string // original command text
}

export interface Pipeline {
  commands: SimpleCommand[]
}

export interface ChainItem {
  op: ChainOp | null // operator that connects this item to the previous one
  pipeline: Pipeline
}

export class ParseError extends Error {
  constructor(public token: string) {
    super(token)
  }
}

/** Expand %VAR%, %VAR:~a,b% and %VAR:x=y%. Unknown variables stay as typed (interactive cmd behaviour). */
export function expandVars(line: string, lookup: (name: string) => string | undefined): string {
  // Like cmd at the prompt: an unknown %name% stays as typed and scanning resumes right after its first %,
  // so in "for %d in (%TEMP%\*)" the %TEMP% still expands.
  let out = ''
  let i = 0
  while (i < line.length) {
    const ch = line[i]
    const end = ch === '%' ? line.indexOf('%', i + 1) : -1
    const body = end > i ? line.slice(i + 1, end) : ''
    if (end > i + 1 && !/^\s/.test(body)) {
      const r = expandOne(body, lookup)
      if (r !== null) { out += r; i = end + 1; continue }
    }
    out += ch
    i++
  }
  return out
}

function expandOne(body: string, lookup: (name: string) => string | undefined): string | null {
  {
    const whole = null
    const colon = body.indexOf(':')
    const name = colon >= 0 ? body.slice(0, colon) : body
    const value = lookup(name)
    if (value === undefined) return whole
    if (colon < 0) return value
    const mod = body.slice(colon + 1)
    const sub = /^~(-?\d+)?(?:,(-?\d+))?$/.exec(mod)
    if (sub) {
      let start = sub[1] ? parseInt(sub[1], 10) : 0
      if (start < 0) start = Math.max(0, value.length + start)
      let end = value.length
      if (sub[2] !== undefined) {
        const len = parseInt(sub[2], 10)
        end = len < 0 ? value.length + len : start + len
      }
      return value.slice(start, Math.max(start, end))
    }
    const eq = mod.indexOf('=')
    if (eq > 0) {
      let from = mod.slice(0, eq)
      const to = mod.slice(eq + 1)
      const anchored = from.startsWith('*')
      if (anchored) from = from.slice(1)
      const idx = value.toLowerCase().indexOf(from.toLowerCase())
      if (idx < 0) return value
      if (anchored) return to + value.slice(idx + from.length)
      const re = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
      return value.replace(re, () => to)
    }
    return whole
  }
}

/** Split into chain items and pipelines, honouring quotes and ^ escapes. */
const CONSUMES_REST = /^\s*@?\s*(if|for)(\s|\/|$)/i

/** Split into chain items and pipelines, honouring quotes, ^ escapes and (blocks).
 *  IF and FOR take the rest of the line as their body, like cmd.exe does. */
export function splitChain(line: string): { op: ChainOp | null; pipes: string[] }[] {
  const result: { op: ChainOp | null; pipes: string[] }[] = []
  let current = ''
  let pipes: string[] = []
  let op: ChainOp | null = null
  let inQuotes = false
  let depth = 0
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (!current.trim() && !inQuotes && depth === 0 && CONSUMES_REST.test(line.slice(i))) {
      current += line.slice(i)
      break
    }
    if (ch === '"') { inQuotes = !inQuotes; current += ch; continue }
    if (!inQuotes && ch === '^' && i + 1 < line.length) { current += '^' + line[i + 1]; i++; continue }
    if (!inQuotes && ch === '(') depth++
    if (!inQuotes && ch === ')' && depth > 0) depth--
    if (!inQuotes && depth === 0 && (ch === '&' || ch === '|')) {
      // "2>&1" and ">&2" are redirections, not operators
      if (ch === '&' && /[<>]$/.test(current)) { current += ch; continue }
      const dbl = line[i + 1] === ch
      if (ch === '|' && !dbl) {
        if (!current.trim()) throw new ParseError('|')
        pipes.push(current)
        current = ''
        continue
      }
      if (!current.trim()) throw new ParseError(dbl ? ch + ch : ch)
      pipes.push(current)
      result.push({ op, pipes })
      pipes = []
      current = ''
      op = dbl ? (ch === '&' ? '&&' : '||') : '&'
      if (dbl) i++
      continue
    }
    current += ch
  }
  if (current.trim()) pipes.push(current)
  else if (pipes.length > 0 || op === '&&' || op === '||') {
    if (pipes.length > 0) throw new ParseError('|')
    if (op !== '&') throw new ParseError(op === '&&' ? '&&' : '||')
  }
  if (pipes.length) result.push({ op, pipes })
  return result
}

/** Index of the ")" matching the "(" at position start, or -1. */
export function matchParen(s: string, start: number): number {
  let depth = 0
  let q = false
  for (let i = start; i < s.length; i++) {
    const ch = s[i]
    if (ch === '"') q = !q
    else if (!q && ch === '^') i++
    else if (!q && ch === '(') depth++
    else if (!q && ch === ')') { depth--; if (depth === 0) return i }
  }
  return -1
}

export function tokenize(s: string): string[] {
  const out: string[] = []
  let cur = ''
  let has = false
  let inQuotes = false
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (ch === '"') { inQuotes = !inQuotes; has = true; continue }
    if (!inQuotes && ch === '^' && i + 1 < s.length) { cur += s[++i]; has = true; continue }
    if (!inQuotes && /[\s,;]/.test(ch)) {
      if (has) { out.push(cur); cur = ''; has = false }
      continue
    }
    cur += ch
    has = true
  }
  if (has) out.push(cur)
  return out
}

/** Remove ^ escapes outside quotes (for echo and other raw-text commands). */
export function unescapeCaret(s: string): string {
  let out = ''
  let inQuotes = false
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (ch === '"') inQuotes = !inQuotes
    if (!inQuotes && ch === '^' && i + 1 < s.length) { out += s[++i]; continue }
    out += ch
  }
  return out
}

const NAME_BREAK = /[\s.\\/:+(;,=]/

export function parseSimple(text: string, builtins: Set<string>): SimpleCommand {
  const redirects: Redirect[] = []
  if (CONSUMES_REST.test(text)) {
    const t = text.replace(/^[\s@]+/, '')
    const m = /^(if|for)/i.exec(t)!
    const argsRaw = t.slice(m[0].length).replace(/^\s+/, '')
    return { name: m[0], argsRaw, args: tokenize(argsRaw), redirects, text }
  }
  let rest = ''
  let inQuotes = false
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') { inQuotes = !inQuotes; rest += ch; continue }
    if (!inQuotes && ch === '(') depth++
    if (!inQuotes && ch === ')' && depth > 0) depth--
    if (depth > 0 && ch !== '(') { rest += ch; continue }
    if (!inQuotes && ch === '^' && i + 1 < text.length) { rest += ch + text[i + 1]; i++; continue }
    if (!inQuotes && (ch === '>' || ch === '<')) {
      let fd: 0 | 1 | 2 = ch === '<' ? 0 : 1
      const prev = rest.slice(-1)
      if ((prev === '1' || prev === '2') && /(^|\s)$/.test(rest.slice(0, -1))) {
        fd = prev === '2' ? 2 : 1
        rest = rest.slice(0, -1)
      }
      let mode: Redirect['mode'] = ch === '<' ? 'read' : 'write'
      if (ch === '>' && text[i + 1] === '>') { mode = 'append'; i++ }
      let j = i + 1
      if (text[j] === '&' && /[12]/.test(text[j + 1] ?? '')) {
        redirects.push({ fd, mode: 'dup', target: text[j + 1] })
        i = j + 1
        continue
      }
      while (j < text.length && /\s/.test(text[j])) j++
      let target = ''
      let q = false
      while (j < text.length) {
        const c = text[j]
        if (c === '"') { q = !q; j++; continue }
        if (!q && (/\s/.test(c) || c === '>' || c === '<')) break
        target += c
        j++
      }
      if (!target) throw new ParseError(ch === '<' ? '<' : '>')
      redirects.push({ fd, mode, target })
      i = j - 1
      continue
    }
    rest += ch
  }
  const trimmed = rest.replace(/^[\s@]+/, '')
  let name = ''
  let argsRaw = ''
  if (trimmed.startsWith('"')) {
    const end = trimmed.indexOf('"', 1)
    name = end > 0 ? trimmed.slice(1, end) : trimmed.slice(1)
    argsRaw = end > 0 ? trimmed.slice(end + 1) : ''
  } else {
    const m = /^\S+/.exec(trimmed)
    const first = m ? m[0] : ''
    name = first
    argsRaw = trimmed.slice(first.length)
    // "cd..", "echo.", "dir/w": builtin name glued to its argument
    const brk = first.search(NAME_BREAK)
    if (brk > 0) {
      const head = first.slice(0, brk)
      if (builtins.has(head.toLowerCase())) {
        name = head
        argsRaw = first.slice(brk) + argsRaw
      }
    }
  }
  const echoLike = /^(echo|title|set|rem)$/i.test(name)
  const raw = echoLike ? argsRaw : argsRaw.replace(/^\s+/, '')
  return { name, argsRaw: raw, args: tokenize(raw), redirects, text }
}

export function parseLine(line: string, builtins: Set<string>): ChainItem[] {
  return splitChain(line).map(item => ({
    op: item.op,
    pipeline: { commands: item.pipes.map(p => parseSimple(p, builtins)) }
  }))
}
