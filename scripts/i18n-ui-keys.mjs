// Lists interface keys t('...') used in src that are missing in src/i18n/<lang>/ui.json
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join } from 'node:path'
const lang = process.argv[2]
const files = []
const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) files.push(p) } }
walk('src')
const keys = new Set()
for (const f of files) {
  const s = readFileSync(f, 'utf8')
  for (const m of s.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)) keys.add(m[1].replace(/\\'/g, "'").replace(/\\n/g, '\n').replace(/\\\\/g, '\\'))
}
// rank titles are translated at runtime by t(RANKS[i].title)
const game = readFileSync('src/game/index.ts', 'utf8')
for (const m of game.matchAll(/title: '([^']+)'/g)) keys.add(m[1])
const p = `src/i18n/${lang}/ui.json`
const have = lang && existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {}
const out = {}
for (const k of keys) if (/[А-Яа-яЁё]/.test(k) && !(k in have)) out[k] = ''
process.stdout.write(JSON.stringify(out, null, 1) + '\n')
console.error(`${Object.keys(out).length} missing`)
