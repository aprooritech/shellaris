// What the person chose in the "Einstellungen" tab: kept across sessions, read at once by every drawing.
import type { EngineInterface } from 'claude-code'

import { speak } from './i18n'
import type { Language } from './i18n'
import { slash } from './ui'

/** Colours of one theme, all six-digit hex, for a dark terminal. `on` is text on the accent, `glow` the brightest light. */
export type Palette = { name: string; accent: string; accent2: string; glow: string; on: string; surface: string; raised: string; line: string; text: string; soft: string; dim: string; link: string }

export const THEMES: Record<string, Palette> = {
  claude: { name: 'Claude', accent: '#ff9a3c', accent2: '#ffd08a', glow: '#fff1dc', on: '#1a1206', surface: '#17171a', raised: '#2f2f39', line: '#454552', text: '#ececf1', soft: '#c9c9d4', dim: '#9797a5', link: '#7db7ff' },
  ozean: { name: 'Ocean', accent: '#38bdf8', accent2: '#818cf8', glow: '#e0f2fe', on: '#04121d', surface: '#0f172a', raised: '#1b2740', line: '#2f3f5f', text: '#e6edf7', soft: '#bccbe0', dim: '#7f90ab', link: '#67e8f9' },
  wald: { name: 'Forest', accent: '#4ade80', accent2: '#a3e635', glow: '#ecfccb', on: '#06210f', surface: '#101a14', raised: '#1a2a20', line: '#2e4636', text: '#e7f3ea', soft: '#bed4c4', dim: '#7d9685', link: '#5eead4' },
  violett: { name: 'Violet', accent: '#a78bfa', accent2: '#f472b6', glow: '#f5f3ff', on: '#140a2e', surface: '#171327', raised: '#241d3d', line: '#3d3363', text: '#efeaff', soft: '#cdc4ea', dim: '#8f85b3', link: '#93c5fd' },
  rose: { name: 'Rose', accent: '#fb7185', accent2: '#fdba74', glow: '#fff1f2', on: '#2a060d', surface: '#1c1216', raised: '#2c1c22', line: '#4a2f38', text: '#fbe9ec', soft: '#e0c3c9', dim: '#a3838b', link: '#fda4af' },
  neon: { name: 'Neon', accent: '#22d3ee', accent2: '#f0abfc', glow: '#ffffff', on: '#001318', surface: '#0a0a14', raised: '#16162a', line: '#2c2c55', text: '#f1f5ff', soft: '#c0c7e8', dim: '#7b82ad', link: '#a3e635' },
  mono: { name: 'Mono', accent: '#e5e5e5', accent2: '#a3a3a3', glow: '#ffffff', on: '#0a0a0a', surface: '#141414', raised: '#303030', line: '#484848', text: '#f0f0f0', soft: '#c8c8c8', dim: '#9a9a9a', link: '#d4d4d4' },
  sonne: { name: 'Sun', accent: '#facc3d', accent2: '#fb8fa8', glow: '#fff7d6', on: '#211503', surface: '#1b1610', raised: '#352a18', line: '#544427', text: '#f8f1e2', soft: '#ddcfb4', dim: '#ac9c7d', link: '#f9a8b8' },
  nacht: { name: 'Night', accent: '#8a9bff', accent2: '#cfd6e4', glow: '#ffffff', on: '#0a0d24', surface: '#0d0f1f', raised: '#22264a', line: '#3a4072', text: '#e9ebf7', soft: '#c2c7dd', dim: '#9096b8', link: '#a9c4ff' },
  kirsche: { name: 'Cherry', accent: '#ff6769', accent2: '#ffa3a3', glow: '#ffe9e6', on: '#25030a', surface: '#1a090d', raised: '#3b111c', line: '#652335', text: '#fbe8ea', soft: '#e3bfc5', dim: '#b58a92', link: '#ffb199' },
  minze: { name: 'Mint', accent: '#4fe8c0', accent2: '#7fd4fa', glow: '#effffa', on: '#032019', surface: '#0b1919', raised: '#143531', line: '#26544d', text: '#e3f6f1', soft: '#b6d8d0', dim: '#7da79e', link: '#9be7ff' },
  nord: { name: 'Nord', accent: '#88c0d0', accent2: '#a9b8dc', glow: '#eceff4', on: '#10181f', surface: '#1f242c', raised: '#2a313c', line: '#4a5568', text: '#eceff4', soft: '#cdd4e0', dim: '#a3aec0', link: '#a3be8c' },
  vampir: { name: 'Vampire', accent: '#ff79c6', accent2: '#bd93f9', glow: '#f8f8f2', on: '#21091a', surface: '#1e1c2a', raised: '#312e45', line: '#514d72', text: '#f8f8f2', soft: '#d2cfe3', dim: '#a9a5c4', link: '#5ff58b' },
  kaffee: { name: 'Coffee', accent: '#d9a876', accent2: '#f0dfc4', glow: '#fff8ec', on: '#21140a', surface: '#1a1411', raised: '#382a21', line: '#5a4537', text: '#f4ebe1', soft: '#d9c9b8', dim: '#ab9684', link: '#b9cfa0' },
  lava: { name: 'Lava', accent: '#ff6c3c', accent2: '#ffb12e', glow: '#fff0d4', on: '#260a02', surface: '#171110', raised: '#3a1d14', line: '#63301f', text: '#fbece5', soft: '#e2c6ba', dim: '#b08e81', link: '#ffcf6b' },
}

export type Settings = {
  thema: string
  sprache: Language
  /** How messages look: filled cards, the same as light outlines ('schlicht'), or Claude Code's own. */
  antwort: 'karten' | 'schlicht' | 'original'
  netz: 'kugel' | 'galaxie' | 'gehirn'
  /** What moves behind the chat. */
  grund: 'aus' | 'sterne' | 'matrix' | 'wellen' | 'schnee' | 'regen' | 'glut' | 'licht' | 'faden' | 'raster'
  /** How clearly it shows. */
  staerke: 'zart' | 'normal' | 'stark'
  leiste: boolean; info: boolean; tasten: boolean; modus: boolean; fremde: boolean; start: boolean; fragen: boolean; bilder: boolean; bewegung: boolean; panel: boolean; rund: boolean; mini: boolean
}
export const DEFAULTS: Settings = { thema: 'claude', sprache: 'en', antwort: 'karten', netz: 'kugel', grund: 'aus', staerke: 'normal', leiste: true, info: true, tasten: true, modus: true, fremde: false, start: true, fragen: true, bilder: true, bewegung: true, panel: true, rund: true, mini: true }

/** The settings and the theme in force. Live bindings: import them and read them while drawing, never copy them. */
export let S: Settings = DEFAULTS
export let P: Palette = THEMES.claude!

/** Takes what was stored, a field at a time: one that is missing or of another kind keeps its default. */
export function merged(stored: unknown): Settings {
  const from = (typeof stored === 'object' && stored !== null ? stored : {}) as Record<string, unknown>, out = { ...DEFAULTS } as Record<string, unknown>
  for (const k of Object.keys(DEFAULTS)) if (typeof from[k] === typeof out[k]) out[k] = from[k]
  // Before there was a choice everything was German: whoever has settings from then keeps it.
  if (from.sprache === undefined && from.thema !== undefined) out.sprache = 'de'
  return out as Settings
}

/** Claude Code's own colours in the tone of a theme. What means good, bad or changed stays as its colour-blind theme has it. */
export function claudeColors(p: Palette) {
  return { name: 'Shellaris', base: 'dark-daltonized', overrides: {
    claude: p.accent, claudeShimmer: p.accent2, briefLabelClaude: p.accent, briefLabelYou: p.accent2, suggestion: p.accent, permission: p.accent, permissionShimmer: p.glow, remember: p.accent2,
    text: p.text, inverseText: p.on, inactive: p.dim, inactiveShimmer: p.soft, subtle: p.line, promptBorder: p.accent, promptBorderShimmer: p.accent2, rate_limit_fill: p.accent, rate_limit_empty: p.line,
    userMessageBackground: p.raised, userMessageBackgroundHover: p.line, bashMessageBackgroundColor: p.raised, memoryBackgroundColor: p.raised, selectionBg: p.line, composerSidebarBackground: p.surface,
  } }
}

/** Where Claude Code keeps its own files. */
export async function claudeHome($: EngineInterface): Promise<string> {
  return slash((await $.env.get('CLAUDE_CONFIG_DIR')) ?? `${(await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))}/.claude`)
}

/** Keeps the theme "Shellaris" in /theme in step: a mod may not choose it, but every open chat that uses it follows the file at once. */
async function paintClaude($: EngineInterface) {
  const path = `${await claudeHome($)}/themes/shellaris.json`, text = JSON.stringify(claudeColors(P), null, 2)
  if ((await $.fs.read(path).catch(() => '')) !== text) await $.fs.write(path, text).catch(x => $.ui.log(`shellaris: theme not written: ${(x as Error).message}`, { to: 'debug' }))
}

function use(s: Settings) { S = s; P = THEMES[s.thema] ?? THEMES.claude!; speak(s.sprache) }

/** Terminals that draw the half circles of the round buttons themselves; in others they depend on the font and may show as boxes, so there the start is square. */
async function drawsRound($: EngineInterface): Promise<boolean> {
  const [wt, program, term] = await Promise.all([$.env.get('WT_SESSION'), $.env.get('TERM_PROGRAM'), $.env.get('TERM')])
  return wt !== undefined || /^(iTerm\.app|WezTerm|ghostty|vscode)$/.test(program ?? '') || /kitty|ghostty/.test(term ?? '')
}

export async function loadSettings($: EngineInterface) {
  const before = JSON.stringify(S)
  const stored = await $.store.get('einstellungen')
  use({ ...merged(stored), ...(stored === undefined && !(await drawsRound($).catch(() => false)) ? { rund: false } : {}) })
  // The greeting and the panel may be on screen already, in the colours of the start.
  if (JSON.stringify(S) !== before) $.ui.invalidate('ui.render')
  await paintClaude($)
}

/** Changes some settings, keeps them, and draws everything again: a rare act of the person's, so the whole chat may follow. */
export async function changeSettings($: EngineInterface, patch: Partial<Settings>) {
  // Another open chat may have changed something since this one read it.
  use({ ...merged(await $.store.get('einstellungen').catch(() => S)), ...patch })
  await $.store.set('einstellungen', S)
  if (patch.thema !== undefined) await paintClaude($)
  $.ui.invalidate('ui.render')
}
