import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { complete, explainError, type Shell, type RunResult } from '../engine'
import { Editor } from './Editor'
import { monoRatio, SIZE_EVENT } from './sizes'
import { t } from '../i18n'

export interface TermLine {
  id: number
  text: string
  kind: 'out' | 'err' | 'cmd' | 'sys' | 'hint'
}

export interface TerminalApi {
  insert: (text: string) => void
  key: (k: 'up' | 'down' | 'tab' | 'enter' | 'left' | 'right' | 'clear') => void
  focus: () => void
  /** Hide the on-screen keyboard (phones) */
  blur: () => void
  print: (text: string, kind?: TermLine['kind']) => void
  reset: () => void
  type: (cmd: string) => void
}

const CMD_COLORS = ['#0c0c0c', '#0037da', '#13a10e', '#3a96dd', '#c50f1f', '#881798', '#c19c00', '#cccccc', '#767676', '#3b78ff', '#16c60c', '#61d6d6', '#e74856', '#b4009e', '#f9f1a5', '#f2f2f2']

export const BANNER = t('Microsoft Windows [Version 10.0.22631.4602]\n(c) Корпорация Майкрософт (Microsoft Corporation). Все права защищены.')

let uid = 1

interface Props {
  shell: Shell
  /** explained: how many plain-language hints were shown for errors */
  onRun?: (line: string, result: RunResult, explained: number) => void
  /** Show plain-language explanations under errors */
  explain?: boolean
  banner?: string
  title: string
  autoFocus?: boolean
  apiRef?: Ref<TerminalApi>
  /** Bumped by the parent when the shell object is replaced. */
  sessionKey?: string | number
}

export function Terminal({ shell, onRun, explain = true, banner = BANNER, title, autoFocus, apiRef, sessionKey }: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  const [lines, setLines] = useState<TermLine[]>(() => initial(banner))
  const [input, setInput] = useState('')
  const [ask, setAsk] = useState<string | null>(null)
  const [, force] = useState(0)
  const histIdx = useRef<number | null>(null)
  const tabState = useRef<{ list: string[]; idx: number } | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setLines(initial(banner))
    setInput('')
    setAsk(shell.pending?.prompt ?? null)
  }, [sessionKey, banner, shell])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [lines, ask])

  // A long command wraps onto the next lines like in real cmd, so it is always fully visible
  // and never needs sideways scrolling. The field grows with its text.
  const grow = () => {
    const el = inputRef.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${el.scrollHeight}px`
    const sc = scrollRef.current
    if (sc && document.activeElement === el) {
      // keep the line with the cursor in view
      const bottom = el.offsetTop + el.offsetHeight
      if (bottom > sc.scrollTop + sc.clientHeight) sc.scrollTop = bottom - sc.clientHeight + 8
    }
  }
  useEffect(grow, [input, ask])

  // Fixed number of columns: the font is fitted so exactly --term-cols characters fill the line
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const fit = () => {
      const root = getComputedStyle(document.documentElement)
      const cols = parseFloat(root.getPropertyValue('--term-cols')) || 50
      const scale = parseFloat(root.getPropertyValue('--font-scale')) || 1
      const cs = getComputedStyle(el)
      const avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2
      const size = Math.max(8, Math.min(15 * scale, avail / (cols * monoRatio())))
      el.style.fontSize = `${size.toFixed(2)}px`
      grow()
      // when the keyboard opens the screen gets shorter: keep the input line in view
      el.scrollTop = el.scrollHeight
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    addEventListener(SIZE_EVENT, fit)
    document.fonts?.ready.then(fit)
    return () => { ro.disconnect(); removeEventListener(SIZE_EVENT, fit) }
  }, [])

  useEffect(() => {
    if (autoFocus && matchMedia('(pointer: fine)').matches) inputRef.current?.focus()
  }, [autoFocus, sessionKey])

  const push = (add: TermLine[], clear = false) =>
    setLines(prev => {
      const next = clear ? add : [...prev, ...add]
      return next.length > 600 ? next.slice(-600) : next
    })

  const run = (raw: string) => {
    const prompt = ask ?? (shell.echoOn ? shell.prompt : '')
    const echoLine: TermLine = { id: uid++, text: prompt + raw, kind: 'cmd' }
    const result = shell.run(raw)
    const out: TermLine[] = []
    let explained = 0
    const cmdName = result.commands.find(c => c.code !== 0)?.name ?? result.commands[0]?.name ?? ''
    for (const l of result.lines) {
      out.push({ id: uid++, text: l.text, kind: l.kind === 'err' ? 'err' : 'out' })
      if (explain && l.kind === 'err') {
        const why = explainError(shell, cmdName, l.text)
        if (why) { out.push({ id: uid++, text: t('Подсказка: ') + why, kind: 'hint' }); explained++ }
      }
    }
    if (result.clear) push(out, true)
    else push([echoLine, ...out, ...(raw.trim() && !ask && out.length ? [{ id: uid++, text: '', kind: 'out' as const }] : [])])
    if (result.exit) push([{ id: uid++, text: t('(exit: в тренажёре окно не закрывается, можно работать дальше)'), kind: 'sys' }])
    setAsk(result.ask ?? null)
    setInput('')
    histIdx.current = null
    tabState.current = null
    force(x => x + 1)
    if (result.edit) setEditing(result.edit)
    onRun?.(raw, result, explained)
  }

  const saveEdit = (text: string | null) => {
    const path = editing
    setEditing(null)
    if (path && text !== null) {
      try {
        shell.fs.writeFile(path, text.replace(/\r?\n/g, '\r\n'))
        push([{ id: uid++, text: t('Блокнот: сохранено в {0}', path), kind: 'sys' }])
      } catch {
        push([{ id: uid++, text: t('Блокнот: не удалось сохранить файл'), kind: 'err' }])
      }
    }
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const history = () => shell.history

  const api: TerminalApi = {
    insert(text) {
      const el = inputRef.current
      if (!el) return
      const s = el.selectionStart ?? input.length
      const e = el.selectionEnd ?? input.length
      const v = input.slice(0, s) + text + input.slice(e)
      setInput(v)
      tabState.current = null
      requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + text.length, s + text.length) })
    },
    key(k) {
      const el = inputRef.current
      if (k === 'enter') return run(input)
      if (k === 'tab') return doTab()
      if (k === 'up' || k === 'down') return navHistory(k)
      if (k === 'clear') { setInput(''); el?.focus(); return }
      if (el) {
        const pos = (el.selectionStart ?? 0) + (k === 'left' ? -1 : 1)
        el.focus()
        el.setSelectionRange(Math.max(0, pos), Math.max(0, pos))
      }
    },
    focus: () => inputRef.current?.focus(),
    blur: () => inputRef.current?.blur(),
    print: (text, kind = 'sys') => push(text.split('\n').map(t => ({ id: uid++, text: t, kind }))),
    reset: () => { setLines(initial(banner)); setAsk(null); setInput('') },
    type: cmd => { setInput(cmd); requestAnimationFrame(() => inputRef.current?.focus()) }
  }
  useImperativeHandle(apiRef, () => api)

  function navHistory(dir: 'up' | 'down') {
    const h = history()
    if (!h.length) return
    let i = histIdx.current ?? h.length
    i = dir === 'up' ? Math.max(0, i - 1) : i + 1
    if (i >= h.length) { histIdx.current = null; setInput(''); return }
    histIdx.current = i
    setInput(h[i])
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (el) { el.focus(); el.setSelectionRange(h[i].length, h[i].length) }
    })
  }

  function doTab() {
    if (!tabState.current) {
      const list = complete(shell, input)
      if (!list.length) return
      tabState.current = { list, idx: 0 }
    } else {
      tabState.current.idx = (tabState.current.idx + 1) % tabState.current.list.length
    }
    const v = tabState.current.list[tabState.current.idx]
    setInput(v)
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (el) { el.focus(); el.setSelectionRange(v.length, v.length) }
    })
  }

  const prompt = ask ?? (shell.echoOn ? shell.prompt : '')
  const c = shell.color
  const colorStyle = c !== '07'
    ? { '--term-bg': CMD_COLORS[parseInt(c[0], 16)], '--term-fg': CMD_COLORS[parseInt(c[1], 16)] } as React.CSSProperties
    : undefined

  return (
    <section className="term" style={colorStyle} aria-label={t('Командная строка')}>
      <header className="term__bar">
        <span className="term__icon" aria-hidden>C:\</span>
        <span className="term__title">{shell.title !== 'Командная строка' ? shell.title : title}</span>
        <span className="term__dots" aria-hidden><i /><i /><i /></span>
      </header>
      <div
        className="term__screen"
        ref={scrollRef}
        onMouseUp={() => { if (!getSelection()?.toString()) inputRef.current?.focus() }}
      >
        <div className="term__lines" role="log" aria-live="polite">
          {lines.map(l => (
            <div key={l.id} className={`term__line term__line--${l.kind}`}>{l.text}</div>
          ))}
        </div>
        <label className="term__input">
          <span className="term__prompt">{prompt}</span>
          <textarea
            ref={inputRef}
            rows={1}
            wrap="soft"
            value={input}
            onChange={e => { setInput(e.target.value.replace(/\r?\n/g, ' ')); tabState.current = null }}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); run(input) }
              else if (e.key === 'Tab') { e.preventDefault(); doTab() }
              else if (e.key === 'ArrowUp') { e.preventDefault(); navHistory('up') }
              else if (e.key === 'ArrowDown') { e.preventDefault(); navHistory('down') }
              else if (e.key === 'Escape') { setInput('') }
              else if (e.key.toLowerCase() === 'l' && e.ctrlKey) { e.preventDefault(); run('cls') }
            }}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="send"
            aria-label={t('Ввод команды')}
          />
        </label>
      </div>
      {editing && createPortal(
        <Editor
          path={editing}
          initial={shell.fs.isFile(editing) ? shell.fs.readFile(editing).replace(/\r\n/g, '\n') : ''}
          onClose={saveEdit}
        />,
        // on phones in lessons the notepad takes the terminal's place (the task strip stays above it);
        // in the sandbox it covers the whole screen
        matchMedia('(max-width: 899px), (pointer: coarse)').matches
          ? (scrollRef.current?.closest('.play')?.querySelector('.play__term') ?? document.body)
          : (scrollRef.current?.parentElement ?? document.body)
      )}
    </section>
  )
}

function initial(banner: string): TermLine[] {
  return banner ? [...banner.split('\n').map(t => ({ id: uid++, text: t, kind: 'out' as const })), { id: uid++, text: '', kind: 'out' }] : []
}
