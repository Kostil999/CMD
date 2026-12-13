// Dumps every translatable content text with its key: node scripts/i18n-dump.mjs > /tmp/ru.json
// With a language: prints only keys missing in src/i18n/<lang>/*.json
import { createServer } from 'vite'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
const lang = process.argv[2]
const server = await createServer({ logLevel: 'error', server: { middlewareMode: true }, appType: 'custom' })
const { contentEntries } = await server.ssrLoadModule('/src/game/localize.ts')
const entries = contentEntries()
let have = {}
if (lang) {
  const dir = `src/i18n/${lang}`
  if (existsSync(dir)) for (const f of readdirSync(dir)) if (f.endsWith('.json')) Object.assign(have, JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')))
}
const out = {}
for (const e of entries) if (!(e.key in have)) out[e.key] = e.ru
const keys = new Set(entries.map(e => e.key))
const stale = Object.keys(have).filter(k => k.includes('.') && !keys.has(k) && !/[А-Яа-я]/.test(k))
process.stdout.write(JSON.stringify(out, null, 1) + '\n')
if (lang) console.error(`${Object.keys(out).length} missing of ${entries.length}; stale: ${stale.join(', ') || 'none'}`)
await server.close()
