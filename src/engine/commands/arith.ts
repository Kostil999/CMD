// SET /A expression evaluator: 32-bit integers, cmd operator precedence, assignments.

export class ArithError extends Error {}

type Tok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string }

function lex(s: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  while (i < s.length) {
    const ch = s[i]
    if (/\s|"/.test(ch)) { i++; continue }
    const num = /^(0x[0-9a-f]+|0[0-7]*|[1-9]\d*)/i.exec(s.slice(i))
    if (num && /\d/.test(ch)) {
      const raw = num[0]
      const v = raw.toLowerCase().startsWith('0x') ? parseInt(raw, 16) : raw.length > 1 && raw.startsWith('0') ? parseInt(raw, 8) : parseInt(raw, 10)
      out.push({ t: 'num', v })
      i += raw.length
      continue
    }
    const id = /^[a-zа-яё_][\wа-яё.$#@]*/i.exec(s.slice(i))
    if (id) { out.push({ t: 'id', v: id[0] }); i += id[0].length; continue }
    const op = /^(<<=|>>=|<<|>>|\+=|-=|\*=|\/=|%=|&=|\^=|\|=|[-+*/%()!~&^|=,])/.exec(s.slice(i))
    if (op) { out.push({ t: 'op', v: op[0] }); i += op[0].length; continue }
    throw new ArithError('Неверный оператор.')
  }
  return out
}

export function evaluate(expr: string, get: (n: string) => string | undefined, set: (n: string, v: string) => void): number {
  const toks = lex(expr)
  let p = 0
  const peek = () => toks[p]
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v
  const i32 = (n: number) => n | 0
  const varValue = (name: string) => {
    const raw = get(name)
    const n = raw === undefined ? 0 : parseInt(raw, 10)
    return Number.isNaN(n) ? 0 : n
  }

  function primary(): number {
    const tk = peek()
    if (!tk) throw new ArithError('Отсутствует операнд.')
    if (tk.t === 'num') { p++; return i32(tk.v) }
    if (tk.t === 'id') { p++; return varValue(tk.v) }
    if (tk.v === '(') {
      p++
      const v = comma()
      if (!isOp(')')) throw new ArithError('Несбалансированные скобки.')
      p++
      return v
    }
    if (tk.v === '-') { p++; return i32(-primary()) }
    if (tk.v === '+') { p++; return primary() }
    if (tk.v === '!') { p++; return primary() === 0 ? 1 : 0 }
    if (tk.v === '~') { p++; return ~primary() }
    throw new ArithError('Отсутствует операнд.')
  }
  const binary = (next: () => number, ops: string[], f: (a: number, b: number, op: string) => number) => (): number => {
    let v = next()
    while (peek()?.t === 'op' && ops.includes(String(peek()!.v))) {
      const op = (toks[p++] as { v: string }).v
      v = i32(f(v, next(), op))
    }
    return v
  }
  const mul = binary(primary, ['*', '/', '%'], (a, b, op) => {
    if ((op === '/' || op === '%') && b === 0) throw new ArithError('Деление на нуль.')
    return op === '*' ? Math.imul(a, b) : op === '/' ? Math.trunc(a / b) : a % b
  })
  const add = binary(mul, ['+', '-'], (a, b, op) => (op === '+' ? a + b : a - b))
  const shift = binary(add, ['<<', '>>'], (a, b, op) => (op === '<<' ? a << b : a >> b))
  const band = binary(shift, ['&'], (a, b) => a & b)
  const bxor = binary(band, ['^'], (a, b) => a ^ b)
  const bor = binary(bxor, ['|'], (a, b) => a | b)

  function assign(): number {
    const tk = peek()
    const nx = toks[p + 1]
    if (tk?.t === 'id' && nx?.t === 'op' && /^(=|\+=|-=|\*=|\/=|%=|&=|\^=|\|=|<<=|>>=)$/.test(nx.v)) {
      p += 2
      const rhs = assign()
      const cur = varValue(tk.v)
      let v: number
      switch (nx.v) {
        case '=': v = rhs; break
        case '+=': v = cur + rhs; break
        case '-=': v = cur - rhs; break
        case '*=': v = Math.imul(cur, rhs); break
        case '/=': if (!rhs) throw new ArithError('Деление на нуль.'); v = Math.trunc(cur / rhs); break
        case '%=': if (!rhs) throw new ArithError('Деление на нуль.'); v = cur % rhs; break
        case '&=': v = cur & rhs; break
        case '^=': v = cur ^ rhs; break
        case '|=': v = cur | rhs; break
        case '<<=': v = cur << rhs; break
        default: v = cur >> rhs
      }
      v = i32(v)
      set(tk.v, String(v))
      return v
    }
    return bor()
  }
  function comma(): number {
    let v = assign()
    while (isOp(',')) { p++; v = assign() }
    return v
  }
  const result = comma()
  if (p < toks.length) throw new ArithError('Отсутствует оператор.')
  return result
}
