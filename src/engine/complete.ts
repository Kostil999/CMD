import type { Shell } from './shell'

/**
 * Tab completion like cmd: completes the last word as a file or folder name.
 * Returns all candidates; the UI cycles through them on repeated Tab.
 */
export function complete(shell: Shell, line: string): string[] {
  // last word, respecting quotes
  const m = /("[^"]*"?|[^\s"]+)$/.exec(line)
  const word = m ? m[1] : ''
  const head = line.slice(0, line.length - word.length)
  const isFirst = head.trim() === ''
  const clean = word.replace(/"/g, '')
  const slash = Math.max(clean.lastIndexOf('\\'), clean.lastIndexOf('/'))
  const dirPart = slash >= 0 ? clean.slice(0, slash + 1) : ''
  const namePart = slash >= 0 ? clean.slice(slash + 1) : clean
  const dirAbs = dirPart ? shell.resolve(dirPart) : shell.cwd
  const out: string[] = []
  if (isFirst && !dirPart) {
    for (const c of shell.commands()) for (const n of c.names) if (n.startsWith(namePart.toLowerCase())) out.push(head + n)
  }
  if (!shell.fs.isDir(dirAbs)) return out
  const lower = namePart.toLowerCase()
  const onlyDirs = /^(cd|chdir|rd|rmdir|pushd)$/i.test(head.trim().split(/\s+/)[0] ?? '')
  for (const n of shell.fs.list(dirAbs)) {
    if (!n.name.toLowerCase().startsWith(lower)) continue
    if (onlyDirs && n.type !== 'dir') continue
    const full = dirPart + n.name
    out.push(head + (/\s/.test(full) ? `"${full}"` : full))
  }
  return out
}
