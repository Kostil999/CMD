import { useEffect, useRef, useState } from 'react'

/** Notepad inside the trainer: opened by "notepad file". Ctrl+S saves, Esc closes. */
export function Editor({ path, initial, onClose }: { path: string; initial: string; onClose: (text: string | null) => void }) {
  const [text, setText] = useState(initial)
  const ref = useRef<HTMLTextAreaElement>(null)
  const name = path.split('\\').pop()
  useEffect(() => { ref.current?.focus() }, [])
  const dirty = text !== initial
  const insert = (t: string) => {
    const el = ref.current
    if (!el) return
    const s = el.selectionStart
    const v = text.slice(0, s) + t + text.slice(el.selectionEnd)
    setText(v)
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + t.length, s + t.length) })
  }
  return (
    <div className="editor" role="dialog" aria-modal="true" aria-label={`Блокнот: ${name}`}>
      <header className="editor__bar">
        <span className="editor__name">{name}{dirty ? ' *' : ''} - Блокнот</span>
        <button type="button" className="editor__btn" onClick={() => onClose(null)}>Закрыть</button>
        <button type="button" className="editor__btn editor__btn--save" onClick={() => onClose(text)}>Сохранить</button>
      </header>
      <textarea
        ref={ref}
        className="editor__area"
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); onClose(text) }
          if (e.key === 'Escape') onClose(null)
          if (e.key === 'Tab') { e.preventDefault(); insert('  ') }
        }}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-label="Текст файла"
      />
      <div className="editor__keys" role="toolbar" aria-label="Символы">
        {['@echo off', '%', '%%', ':', '>', '>>', '"', '(', ')', '==', '\\'].map(k => (
          <button key={k} type="button" className="qk__k" onPointerDown={e => e.preventDefault()} onClick={() => insert(k)}>{k}</button>
        ))}
      </div>
    </div>
  )
}
