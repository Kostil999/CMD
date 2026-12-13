// Interface language. Pure TS (no DOM, no React): content, game and UI all read it.
// Russian is the source language: every text is written in Russian in the code,
// and a dictionary for another language replaces it by key.
//  - interface strings: t('Русский текст') - the Russian text is the key;
//  - content (lessons, missions, drills, cards, "Зачем?"): keyed by a stable path, see localizeContent().
// A missing translation falls back to Russian, so nothing breaks while a text is not translated yet.

export type Lang = 'ru' | 'de' | 'en'

export const LANGS: { id: Lang; label: string; name: string }[] = [
  { id: 'ru', label: 'RU', name: 'Русский' },
  { id: 'de', label: 'DE', name: 'Deutsch' },
  { id: 'en', label: 'EN', name: 'English' }
]

export type Dict = Record<string, string>

let current: Lang = 'ru'
let dict: Dict = {}

export const lang = () => current

/** Switch the language. The dictionary is loaded by the platform layer (web: dynamic import). */
export function setLang(l: Lang, d: Dict = {}) {
  current = l
  dict = l === 'ru' ? {} : d
}

const fill = (s: string, args: (string | number | undefined)[]) =>
  args.length ? s.replace(/\{(\d+)\}/g, (m, i) => (args[+i] !== undefined ? String(args[+i]) : m)) : s

/** Interface string: the Russian text is both the key and the fallback. {0}, {1} are replaced by args. */
export function t(ru: string, ...args: (string | number | undefined)[]): string {
  return fill(dict[ru] ?? ru, args)
}

/** Plural forms: Russian needs three (1 урок, 2 урока, 5 уроков), German and English two. */
export function plural(n: number, ru: [string, string, string], de: [string, string], en: [string, string]): string {
  if (current === 'de') return n === 1 ? de[0] : de[1]
  if (current === 'en') return n === 1 ? en[0] : en[1]
  const a = Math.abs(n) % 100, b = a % 10
  if (a > 10 && a < 20) return ru[2]
  if (b === 1) return ru[0]
  if (b >= 2 && b <= 4) return ru[1]
  return ru[2]
}

/** Content text by key, with the Russian original as fallback. */
export function tk(key: string, ru: string): string {
  return dict[key] ?? ru
}

export function isLang(x: unknown): x is Lang {
  return x === 'ru' || x === 'de' || x === 'en'
}

const sources = new WeakMap<object, object>()

/** Remember the Russian original of a content object before its texts are replaced. */
export function keepSource(o: object) {
  if (!sources.has(o)) sources.set(o, Array.isArray(o) ? [...o] : { ...o })
}

/** The Russian original of a content object. Game rules (which drill fits which lesson) read texts
 *  through it, so they work the same in every language. */
export function source<T extends object>(o: T): T {
  return (sources.get(o) as T | undefined) ?? o
}
