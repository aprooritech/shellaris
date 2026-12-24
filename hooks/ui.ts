// The shared look: one icon per thing, theme keys only (they follow the person's theme, the colour-blind ones too).
import { decimal, t } from './i18n'

/** How the panel opens: wide enough for its tabs, and with nothing painted behind it, so that it is no block beside the chat. */
export const PANEL = { id: 'shellaris', title: 'Shellaris', columns: 48, rows: 26, backgroundColor: 'transparent' } as const

export const ICON = {
  claude: '✦', neu: '✚', rechts: '◫', unten: '⬓', tab: '◳', chats: '◷', dateien: '▤', gehirn: '❋',
  modell: '◆', git: '⎇', ordner: '⌂', auf: '▾', hoch: '▴', mikro: '🎙', telefon: '✆', zu: '▸', ok: '✓', fehler: '✗', warnung: '▲', frage: '?',
  stift: '✎', befehl: '❯', suche: '⌕', lesen: '◎', web: '◍', aufgabe: '▣', offen: '▢', laeuft: '◐', punkt: '●', ring: '○', optionen: '≡', konnektoren: '⇄',
} as const

/** A quarter-filled moon for a share from 0 to 100. */
export const moon = (percent: number) => ['○', '◔', '◑', '◕', '●'][Math.max(0, Math.min(4, Math.round(percent / 25)))] ?? '○'

export const slash = (path: string) => path.replace(/\\/g, '/')

/** `path` below `root`, or the whole path when it lies elsewhere. Windows paths compare without case. */
export function rel(root: string, path: string): string {
  const r = slash(root).replace(/\/+$/, ''), p = slash(path)
  return p.toLowerCase().startsWith(`${r.toLowerCase()}/`) ? p.slice(r.length + 1) : p
}

export const base = (path: string) => slash(path).replace(/\/+$/, '').split('/').pop() ?? path

/** Cuts in the middle, so the start and the file name both stay readable. */
export const middle = (text: string, max: number) =>
  text.length <= max ? text : max < 4 ? text.slice(0, Math.max(0, max)) : `${text.slice(0, Math.ceil((max - 1) / 2))}…${text.slice(text.length - Math.floor((max - 1) / 2))}`

/** At most `max` cells of a text; what goes is marked. */
export function cut(text: string, max: number): string {
  if (cells(text) <= max) return text
  let kept = ''
  for (const ch of text) { if (cells(kept + ch) > max - 1) break; kept += ch }
  return `${kept}…`
}
/** Fills a text up to `size` cells. */
export const pad = (text: string, size: number) => text + ' '.repeat(Math.max(0, size - cells(text)))

export const kilo = (n: number) => (n < 1000 ? String(Math.round(n)) : n < 999_500 ? `${Math.round(n / 1000)}k` : `${decimal(n / 1_000_000, 1)} M`)

export function dauer(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`
}

type ToolLook = { icon: string; verb: string; target: string }
const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

/** What a tool call is about, in plain words: the icon, the verb and its object. */
export function describeTool(tool: string, input: unknown): ToolLook {
  const i = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const file = base(text(i.file_path ?? i.notebook_path ?? i.path))
  switch (tool) {
    case 'Read': return { icon: ICON.lesen, verb: t('Reads'), target: file }
    case 'Edit': return { icon: ICON.stift, verb: t('Edits'), target: file }
    case 'NotebookEdit': return { icon: ICON.stift, verb: t('Edits'), target: file }
    case 'Write': return { icon: ICON.stift, verb: t('Writes'), target: file }
    case 'Bash':
    case 'PowerShell': return { icon: ICON.befehl, verb: t('Command'), target: text(i.description) || text(i.command) }
    case 'Grep': return { icon: ICON.suche, verb: t('Searches'), target: text(i.pattern) }
    case 'Glob': return { icon: ICON.suche, verb: t('Finds files'), target: text(i.pattern) }
    case 'WebSearch': return { icon: ICON.web, verb: t('Searches the web'), target: text(i.query) }
    case 'WebFetch': return { icon: ICON.web, verb: t('Opens web page'), target: text(i.url).replace(/^https?:\/\//, '') }
    case 'Agent': return { icon: ICON.gehirn, verb: t('Starts agent'), target: text(i.description) }
    case 'Workflow': return { icon: ICON.gehirn, verb: t('Starts workflow'), target: text(i.name) }
    case 'SendMessage': return { icon: ICON.gehirn, verb: t('Writes to agent'), target: text(i.to) }
    case 'SubagentHandback': return { icon: ICON.ok, verb: t('Hands back the result'), target: '' }
    case 'AskUserQuestion': return { icon: ICON.frage, verb: t('Asks you'), target: '' }
    case 'TaskCreate': return { icon: ICON.aufgabe, verb: t('New task'), target: text(i.subject) }
    case 'TaskUpdate':
    case 'TaskList':
    case 'TaskGet':
    case 'TodoWrite': return { icon: ICON.aufgabe, verb: t('Tasks'), target: text(i.subject) }
    case 'Skill': return { icon: ICON.claude, verb: t('Uses skill'), target: text(i.skill) }
    case 'ToolSearch': return { icon: ICON.suche, verb: t('Loads tool'), target: text(i.query).replace(/^select:/, '') }
  }
  const mcp = /^mcp__(.+?)__(.+)$/.exec(tool)
  return mcp ? { icon: '◇', verb: mcp[1]!.replace(/_/g, ' '), target: mcp[2]!.replace(/_/g, ' ') } : { icon: '◇', verb: tool, target: '' }
}

/** Signs drawn as emoji by themselves, and hands and people, take two cells; others, like the microphone 🎙, only with U+FE0F behind them. */
const EMOJI = /[\p{Emoji_Presentation}\p{Emoji_Modifier_Base}]/u

/** How many terminal cells a text takes: wide letters and emoji take two, joiners and accents none. */
export function cells(value: string): number {
  let n = 0, last = 0, joined = false
  for (const ch of value) {
    const c = ch.codePointAt(0)!
    // An emoji sign makes a narrow one before it wide.
    if (c === 0xfe0f && last === 1) { n++; last = 2; continue }
    if (joined || (last > 0 && c >= 0x1f3fb && c <= 0x1f3ff)) { joined = false; continue }
    if (c === 0x200d) { joined = last > 0; continue }
    if (c < 32 || (c >= 0x300 && c <= 0x36f) || c === 0x200b || c === 0x200d || c === 0x20e3 || (c >= 0xfe00 && c <= 0xfe0f)) continue
    const isWide = (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe6f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0x1f200 && c <= 0x1f265) || (c >= 0x20000 && c <= 0x3fffd)
      // Flags are two signs of one cell each.
      || (c > 0x2300 && !(c >= 0x1f1e6 && c <= 0x1f1ff) && EMOJI.test(ch))
    last = isWide ? 2 : 1; n += last
  }
  return n
}

/** The longest set of labels that fits: each step is a whole row, the last one is taken whatever its size. */
export function fit(steps: string[][], width: number): string[] {
  return steps.find(row => row.reduce((n, l) => n + cells(l) + 3, 0) <= width) ?? steps.at(-1)!
}
