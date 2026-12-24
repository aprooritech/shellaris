// The language of the mod. The code says everything in English, and `t` looks up what that is in the chosen one.
import { WORDS } from './words'

export const LANGUAGES = { en: 'English', de: 'Deutsch', es: 'Español', fr: 'Français', pt: 'Português', zh: '中文' } as const
export type Language = keyof typeof LANGUAGES
const ORDER: readonly Language[] = ['de', 'es', 'fr', 'pt', 'zh']

let language: Language = 'en'
export function speak(l: Language) { language = l }

/** A text in the chosen language, with `{0}`, `{1}` … filled in. English where there is no translation. */
export function t(text: string, ...values: (string | number)[]): string {
  return (WORDS[text]?.[ORDER.indexOf(language)] ?? text).replace(/\{(\d)\}/g, (_, i) => String(values[Number(i)] ?? ''))
}

/** The same for a number, which is `{0}`: `one` for a single thing, `more` for any other count. */
export const many = (n: number, one: string, more: string) => t(n === 1 ? one : more, n)

/** Marks a text that is translated only where it is shown, since a constant is made before the language is known. */
export const later = (text: string) => text

/** A number with its decimals as the language writes them. */
export const decimal = (n: number, digits: number) => (language === 'en' || language === 'zh' ? n.toFixed(digits) : n.toFixed(digits).replace('.', ','))
