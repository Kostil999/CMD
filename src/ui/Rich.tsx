import { Fragment, type ReactNode } from 'react'

/** Renders lesson text: blank lines split paragraphs, `code` and **bold** inline. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i}>{inline(para)}</p>
      ))}
    </>
  )
}

export function inline(s: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /`([^`]+)`|\*\*([^*]+)\*\*|\n/g
  let last = 0
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(<Fragment key={k++}>{s.slice(last, m.index)}</Fragment>)
    if (m[1] !== undefined) out.push(<code key={k++}>{m[1]}</code>)
    else if (m[2] !== undefined) out.push(<strong key={k++}>{m[2]}</strong>)
    else out.push(<br key={k++} />)
    last = m.index + m[0].length
  }
  if (last < s.length) out.push(<Fragment key={k++}>{s.slice(last)}</Fragment>)
  return out
}
