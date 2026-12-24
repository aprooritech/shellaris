// Draws the parts of a reply: tables, lists, cards, charts, columns and flowcharts, never wider than they are told.
import type { Elements, RenderElement } from 'claude-code'

import { Canvas } from './brain-shape'
import { later } from './i18n'
import { drawFlow, parseFlow } from './flow'
import type { Ink } from './flow'
import { blocks, columnsFor, entriesOf, inline, plainOf, wrap } from './md'
import type { Block, Entry, Span } from './md'
import { P, S } from './settings'
import { cells, cut, ICON } from './ui'

export type Table = Elements['terminal']

/** The colours of a chart. */
const tone = () => ({ accent: P.accent, other: P.link, text: P.soft, strong: P.text, line: P.line, dim: P.dim, note: P.accent2, track: P.raised })

const GOOD = /^(ja|yes|fertig|erledigt|ok|okay|bestanden|aktiv|done|pass|passed|true|✓|✔|✅)$/i, BAD = /^(nein|no|fehler|fehlgeschlagen|kaputt|failed|fail|error|false|✗|✘|❌)$/i, OPEN = /^(offen|ausstehend|geplant|teilweise|läuft|in arbeit|todo|pending|wip)$/i
/** A cell that is a verdict gets its sign in front, so colour is never all there is. */
export function verdict(text: string): { icon: string; color: 'success' | 'error' | 'warning'; word: string } | undefined {
  const t = text.trim(), word = /^[✓✔✅✗✘❌]$/.test(t) ? '' : ` ${t}`
  return GOOD.test(t) ? { icon: ICON.ok, color: 'success', word } : BAD.test(t) ? { icon: ICON.fehler, color: 'error', word } : OPEN.test(t) ? { icon: ICON.laeuft, color: 'warning', word } : undefined
}

function bars(ui: Table, title: string, entries: Entry[], width: number): RenderElement | undefined {
  const { Box, Text } = ui
  if (entries.some(x => x.value < 0)) return undefined
  const top = Math.max(...entries.map(x => x.value)), side = Math.min(Math.floor(width / 3), Math.max(...entries.map(x => cells(x.label)))), end = Math.max(...entries.map(x => cells(x.shown)))
  const room = Math.min(56, width - side - end - 3), c = tone()
  if (room < 6) return undefined
  return (
    <Box flexDirection="column">
      {title !== '' && <Text bold color={c.strong}>{title}</Text>}
      {entries.map(x => {
        const n = top === 0 ? 0 : Math.max(x.value > 0 ? 1 : 0, Math.round((x.value / top) * room)), label = cut(x.label, side)
        return <Text color={c.text}>{' '.repeat(Math.max(0, side - cells(label)))}{label} <Text color={x.value === top ? c.accent : c.other}>{'▆'.repeat(n)}</Text>{c.track !== undefined && <Text color={c.track}>{'▆'.repeat(room - n)}</Text>} <Text bold={x.value === top} color={x.value === top ? c.strong : c.text}>{x.shown}</Text></Text>
      })}
    </Box>
  )
}

function line(ui: Table, title: string, entries: Entry[], width: number): RenderElement | undefined {
  const { Box, Text } = ui
  if (entries.length < 2) return undefined
  const values = entries.map(x => x.value), top = Math.max(...values), low = Math.min(...values), side = Math.max(...entries.map(x => cells(x.shown)))
  const cols = Math.min(72, width - side - 2), rows = 8
  if (cols < 16) return undefined
  const c = tone(), canvas = new Canvas(cols, rows), at = entries.map((x, i) => ({ x: (i / (entries.length - 1)) * (cols * 2 - 3) + 1, y: (1 - (x.value - low) / (top - low || 1)) * (rows * 4 - 4) + 1 }))
  at.slice(1).forEach((p, i) => canvas.line(at[i]!, p, c.accent, 10))
  for (const p of at) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) canvas.dot(p.x + dx, p.y + dy, c.strong, 20)
  const mark = (r: number) => (r === 0 ? entries.find(x => x.value === top)!.shown : r === rows - 1 ? entries.find(x => x.value === low)!.shown : '')
  const first = entries[0]!.label, last = entries.at(-1)!.label, mid = entries.length > 4 ? entries[Math.floor((entries.length - 1) / 2)]!.label : ''
  const left = cut(first, Math.floor(cols / 3)), right = cut(last, Math.floor(cols / 3)), middle = cut(mid, Math.floor(cols / 3) - 2), free = cols - cells(left) - cells(right) - cells(middle)
  return (
    <Box flexDirection="column">
      {title !== '' && <Text bold color={c.strong}>{title}</Text>}
      {canvas.runs().map((row, r) => <Text><Text color={c.dim}>{mark(r).padStart(side)} </Text><Text color={c.line}>{mark(r) === '' ? '│' : '┤'}</Text>{row.map(x => <Text color={x.ink}>{x.text}</Text>)}</Text>)}
      <Text><Text color={c.line}>{' '.repeat(side + 1)}╰{'─'.repeat(cols)}</Text></Text>
      <Text color={c.dim}>{' '.repeat(side + 2)}{left}{' '.repeat(Math.max(1, Math.floor(free / 2)))}{middle}{' '.repeat(Math.max(1, Math.ceil(free / 2)))}{right}</Text>
    </Box>
  )
}

function flow(ui: Table, source: string, width: number): RenderElement | undefined {
  const { Box, Text } = ui
  const parsed = parseFlow(source), picture = parsed && drawFlow(parsed, width), c = tone()
  const ink: Record<Ink, string> = { line: c.dim, quiet: c.line, box: c.other, choice: 'warning', text: c.strong, note: c.note }
  return picture && (
    <Box flexDirection="column">
      {picture.rows.map(row => <Text>{row.map(r => <Text color={ink[r.ink]}>{r.text}</Text>)}</Text>)}
      {picture.back.map(b => <Text color={c.dim}>{b}</Text>)}
    </Box>
  )
}

function columns(ui: Table, source: string, width: number): RenderElement | undefined {
  const { Box, Markdown } = ui
  const parts = source.split(/^\s*-{3,}\s*$/m).map(p => p.trim()).filter(Boolean)
  if (parts.length < 2 || parts.length > 6) return undefined
  const each = Math.floor((width - (parts.length - 1)) / parts.length), isWide = each >= 24
  return (
    <Box flexDirection={isWide ? 'row' : 'column'} gap={isWide ? 1 : 0}>
      {parts.map(p => <Box borderStyle="round" borderColor={P.line} paddingX={1} width={isWide ? each : width} flexDirection="column"><Markdown text={p} /></Box>)}
    </Box>
  )
}

/** The names of the fences that become a drawing. */
export const DRAWN = ['bars', 'line', 'columns', 'mermaid']

/** A fence as a drawing; undefined when it is none or its content cannot be drawn. */
export function drawing(ui: Table, lang: string, source: string, width: number): RenderElement | undefined {
  if (lang === 'columns') return columns(ui, source, width)
  if (lang === 'mermaid') {
    const pie = /^\s*pie\b(?:\s+showData)?(?:\s+title\s+(.*))?/.exec(source), data = pie && entriesOf(source.split('\n').slice(1).filter(l => !/^\s*title\b/.test(l)).join('\n'))
    return data ? bars(ui, pie[1] ?? '', data.entries, width) : flow(ui, source, width)
  }
  const data = lang === 'bars' || lang === 'line' ? entriesOf(source) : undefined
  return data && (lang === 'bars' ? bars : line)(ui, data.title, data.entries, width)
}

export const NOTE: Record<string, { icon: string; title: string; color: string }> = {
  NOTE: { icon: 'ⓘ', title: later('Note'), color: 'suggestion' }, TIP: { icon: ICON.claude, title: later('Tip'), color: 'success' }, IMPORTANT: { icon: ICON.punkt, title: later('Important'), color: 'permission' },
  WARNING: { icon: ICON.warnung, title: later('Warning'), color: 'warning' }, CAUTION: { icon: ICON.fehler, title: later('Caution'), color: 'error' },
}

const parsed = new Map<string, Block[]>()
/** The parts of a text, kept, for a reply is drawn many times. */
export function partsOf(text: string): Block[] {
  let list = parsed.get(text)
  if (list === undefined) {
    list = blocks(text)
    parsed.set(text, list)
    if (parsed.size > 300) parsed.delete(parsed.keys().next().value!)
  }
  return list
}

export type Extra = { copy: (source: string) => RenderElement; image: (alt: string, path: string) => RenderElement }
