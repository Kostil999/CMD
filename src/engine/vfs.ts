// Virtual Windows-like file system. Pure TypeScript, no DOM: reusable in React Native.

export interface Attrs {
  readonly?: boolean
  hidden?: boolean
  system?: boolean
}

export interface FileNode {
  type: 'file'
  name: string
  content: string
  mtime: number
  attrs?: Attrs
}

export interface DirNode {
  type: 'dir'
  name: string
  children: Record<string, FsNode> // key: lowercased name
  mtime: number
  attrs?: Attrs
}

export type FsNode = FileNode | DirNode

export interface FsSnapshot {
  drives: Record<string, DirNode> // key: upper drive letter, e.g. "C"
}

export class FsError extends Error {
  constructor(public code: 'NOT_FOUND' | 'PATH_NOT_FOUND' | 'EXISTS' | 'NOT_DIR' | 'NOT_FILE' | 'NOT_EMPTY' | 'ACCESS' | 'BAD_NAME' | 'NO_DRIVE') {
    super(code)
  }
}

const BAD_CHARS = /[<>:"/\\|?*]/

export function isValidName(name: string): boolean {
  if (!name || name === '.' || name === '..') return false
  if (BAD_CHARS.test(name)) return false
  if (/[ .]$/.test(name)) return false
  return !/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(name)
}

export function wildcardToRegExp(pattern: string): RegExp {
  let re = ''
  for (const ch of pattern) {
    if (ch === '*') re += '.*'
    else if (ch === '?') re += '.'
    else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  // "*.*" matches names without a dot too, like real cmd
  if (pattern === '*.*') return /^.*$/i
  return new RegExp('^' + re + '$', 'i')
}

export function hasWildcard(s: string): boolean {
  return /[*?]/.test(s)
}

export class VirtualFS {
  drives: Record<string, DirNode>

  constructor(snapshot?: FsSnapshot) {
    this.drives = snapshot ? structuredClone(snapshot.drives) : { C: mkDir('C:') }
  }

  snapshot(): FsSnapshot {
    return { drives: structuredClone(this.drives) }
  }

  /** Normalize any path against cwd into "C:\A\B" form (original case kept where it exists). */
  resolve(cwd: string, input: string): string {
    let p = input.trim().replace(/\//g, '\\')
    if (p.startsWith('"') && p.endsWith('"') && p.length >= 2) p = p.slice(1, -1)
    let drive = cwd.slice(0, 1).toUpperCase()
    let rest: string
    const m = /^([a-zA-Z]):(.*)$/.exec(p)
    if (m) {
      drive = m[1].toUpperCase()
      rest = m[2]
      if (!rest.startsWith('\\')) {
        // "D:foo" relative to drive cwd; we keep it simple: relative to drive root or cwd if same drive
        const base = drive === cwd[0].toUpperCase() ? cwd.slice(2) : '\\'
        rest = base + (base.endsWith('\\') ? '' : '\\') + rest
      }
    } else if (p.startsWith('\\')) {
      rest = p
    } else {
      const base = cwd.slice(2)
      rest = base + (base.endsWith('\\') ? '' : '\\') + p
    }
    const parts: string[] = []
    for (const seg of rest.split('\\')) {
      if (!seg || seg === '.') continue
      if (seg === '..') { parts.pop(); continue }
      // "..." and more dots act like "." in Windows
      if (/^\.+$/.test(seg)) continue
      parts.push(seg.replace(/[ .]+$/, '') || seg)
    }
    // restore real case of existing segments
    let node: FsNode | undefined = this.drives[drive]
    const out: string[] = []
    for (const seg of parts) {
      const child: FsNode | undefined = node && node.type === 'dir' ? node.children[seg.toLowerCase()] : undefined
      out.push(child ? child.name : seg)
      node = child
    }
    return drive + ':\\' + out.join('\\')
  }

  split(abs: string): { drive: string; parts: string[] } {
    const drive = abs[0].toUpperCase()
    const parts = abs.slice(3).split('\\').filter(Boolean)
    return { drive, parts }
  }

  parentOf(abs: string): string {
    const { drive, parts } = this.split(abs)
    parts.pop()
    return drive + ':\\' + parts.join('\\')
  }

  baseName(abs: string): string {
    const { parts } = this.split(abs)
    return parts[parts.length - 1] ?? ''
  }

  hasDrive(letter: string): boolean {
    return !!this.drives[letter.toUpperCase()]
  }

  get(abs: string): FsNode | undefined {
    const { drive, parts } = this.split(abs)
    let node: FsNode | undefined = this.drives[drive]
    for (const seg of parts) {
      if (!node || node.type !== 'dir') return undefined
      node = node.children[seg.toLowerCase()]
    }
    return node
  }

  isDir(abs: string): boolean {
    return this.get(abs)?.type === 'dir'
  }

  isFile(abs: string): boolean {
    return this.get(abs)?.type === 'file'
  }

  dir(abs: string): DirNode {
    const n = this.get(abs)
    if (!n) throw new FsError(this.get(this.parentOf(abs)) ? 'NOT_FOUND' : 'PATH_NOT_FOUND')
    if (n.type !== 'dir') throw new FsError('NOT_DIR')
    return n
  }

  list(abs: string, includeHidden = false): FsNode[] {
    const d = this.dir(abs)
    return Object.values(d.children)
      .filter(n => includeHidden || !n.attrs?.hidden)
      .sort((a, b) => a.name.localeCompare(b.name, 'ru', { sensitivity: 'base' }))
  }

  /** Expand a path that may contain wildcards in its last segment. Returns absolute paths. */
  glob(cwd: string, pattern: string, includeHidden = false): string[] {
    const abs = this.resolve(cwd, pattern)
    const name = this.baseName(abs)
    if (!hasWildcard(name)) return this.get(abs) ? [abs] : []
    const parent = this.parentOf(abs)
    const p = this.get(parent)
    if (!p || p.type !== 'dir') return []
    const re = wildcardToRegExp(name)
    return this.list(parent, includeHidden)
      .filter(n => re.test(n.name))
      .map(n => join(parent, n.name))
  }

  mkdir(abs: string, recursive = true): void {
    const { drive, parts } = this.split(abs)
    let node = this.drives[drive]
    if (!node) throw new FsError('NO_DRIVE')
    if (parts.length === 0) throw new FsError('EXISTS')
    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i]
      if (!isValidName(seg)) throw new FsError('BAD_NAME')
      const key = seg.toLowerCase()
      const child = node.children[key]
      const last = i === parts.length - 1
      if (child) {
        if (child.type !== 'dir') throw new FsError(last ? 'EXISTS' : 'PATH_NOT_FOUND')
        if (last) throw new FsError('EXISTS')
        node = child
      } else {
        if (!last && !recursive) throw new FsError('PATH_NOT_FOUND')
        const d = mkDir(seg)
        node.children[key] = d
        node.mtime = Date.now()
        node = d
      }
    }
  }

  writeFile(abs: string, content: string, append = false): void {
    const parent = this.get(this.parentOf(abs))
    if (!parent || parent.type !== 'dir') throw new FsError('PATH_NOT_FOUND')
    const name = this.baseName(abs)
    if (!isValidName(name)) throw new FsError('BAD_NAME')
    const key = name.toLowerCase()
    const existing = parent.children[key]
    if (existing?.type === 'dir') throw new FsError('ACCESS')
    if (existing?.attrs?.readonly) throw new FsError('ACCESS')
    if (existing) {
      existing.content = append ? existing.content + content : content
      existing.mtime = Date.now()
    } else {
      parent.children[key] = { type: 'file', name, content, mtime: Date.now() }
    }
    parent.mtime = Date.now()
  }

  readFile(abs: string): string {
    const n = this.get(abs)
    if (!n) throw new FsError('NOT_FOUND')
    if (n.type !== 'file') throw new FsError('ACCESS')
    return n.content
  }

  remove(abs: string, recursive = false): void {
    const parentPath = this.parentOf(abs)
    const parent = this.get(parentPath)
    const node = this.get(abs)
    if (!node || !parent || parent.type !== 'dir') throw new FsError('NOT_FOUND')
    if (abs.length <= 3) throw new FsError('ACCESS')
    if (node.type === 'dir' && !recursive && Object.keys(node.children).length > 0) throw new FsError('NOT_EMPTY')
    if (node.attrs?.readonly && node.type === 'file') throw new FsError('ACCESS')
    delete parent.children[node.name.toLowerCase()]
    parent.mtime = Date.now()
  }

  /** Move or rename a node. dest is the full new absolute path. */
  move(src: string, dest: string): void {
    const node = this.get(src)
    if (!node) throw new FsError('NOT_FOUND')
    const destParent = this.get(this.parentOf(dest))
    if (!destParent || destParent.type !== 'dir') throw new FsError('PATH_NOT_FOUND')
    const newName = this.baseName(dest)
    if (!isValidName(newName)) throw new FsError('BAD_NAME')
    if ((dest + '\\').toLowerCase().startsWith(src.toLowerCase() + '\\')) throw new FsError('ACCESS')
    const existing = destParent.children[newName.toLowerCase()]
    if (existing && existing !== node) throw new FsError('EXISTS')
    const srcParent = this.get(this.parentOf(src)) as DirNode
    delete srcParent.children[node.name.toLowerCase()]
    node.name = newName
    destParent.children[newName.toLowerCase()] = node
    srcParent.mtime = destParent.mtime = Date.now()
  }

  copyFile(src: string, dest: string): void {
    const n = this.get(src)
    if (!n || n.type !== 'file') throw new FsError('NOT_FOUND')
    this.writeFile(dest, n.content)
  }

  copyTree(src: string, dest: string): number {
    const n = this.get(src)
    if (!n) throw new FsError('NOT_FOUND')
    if (n.type === 'file') { this.writeFile(dest, n.content); return 1 }
    if (!this.isDir(dest)) this.mkdir(dest)
    let count = 0
    for (const c of Object.values(n.children)) count += this.copyTree(join(src, c.name), join(dest, c.name))
    return count
  }

  size(node: FsNode): number {
    if (node.type === 'file') return utf8Length(node.content)
    return Object.values(node.children).reduce((s, c) => s + this.size(c), 0)
  }
}

export function join(dir: string, name: string): string {
  return dir.endsWith('\\') ? dir + name : dir + '\\' + name
}

export function utf8Length(s: string): number {
  let n = 0
  for (const ch of s) {
    const c = ch.codePointAt(0)!
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4
  }
  return n
}

export function mkDir(name: string): DirNode {
  return { type: 'dir', name, children: {}, mtime: Date.now() }
}

/** Build a tree from a compact description: { "Users\\user\\notes.txt": "text", "Temp\\": null } */
export function buildFs(spec: Record<string, string | null>, drive = 'C'): VirtualFS {
  const fs = new VirtualFS()
  if (!fs.drives[drive]) fs.drives[drive] = mkDir(drive + ':')
  for (const [path, content] of Object.entries(spec)) {
    const abs = drive + ':\\' + path.replace(/\\$/, '')
    if (content === null) {
      if (!fs.isDir(abs)) fs.mkdir(abs)
    } else {
      const parent = fs.parentOf(abs)
      if (!fs.isDir(parent)) fs.mkdir(parent)
      fs.writeFile(abs, content)
    }
  }
  return fs
}
