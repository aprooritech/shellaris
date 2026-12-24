// The app look: replies as cards in the colours of the chosen theme, filled or, in the light look, as outlines.
import type { RenderElement } from 'claude-code'

import { drawing, NOTE, partsOf, verdict } from './draw'
import type { Extra, Table } from './draw'
import { t } from './i18n'
import { columnsFor, inline, pieces, plainOf, wrap } from './md'
import type { Block, Span } from './md'
import { P, S } from './settings'
import { cells, ICON } from './ui'

/** The light look: outlines the window shines through, instead of filled areas. */
const isLight = () => S.antwort === 'schlicht'

/** A blank that no line break can swallow, for the rim of a pill. */
const RIM = '\ue000'
const pills = (list: Span[]) => list.map(s => (s.code ? { ...s, text: `${RIM}${s.text}${RIM}` } : s))
const bare = (text: string) => text.replaceAll(RIM, ' ')

type Ink = { color?: string; ground?: string; bold?: boolean }
function runs(ui: Table, list: Span[], ink: Ink = {}): RenderElement[] {
  const { Link, Text } = ui
  return list.map(s => {
    const isLink = s.href !== undefined || s.file, isBold = ink.bold || s.bold
    const text = <Text bold={isBold} italic={s.italic} strikethrough={s.strike} underline={s.href !== undefined} color={s.code || isLink ? P.link : s.bold ? P.text : (ink.color ?? P.soft)} {...(s.code ? { backgroundColor: ink.ground === P.raised && !isLight() ? P.surface : P.raised } : {})}>{bare(s.text)}</Text>
    return s.href !== undefined && /^https?:/.test(s.href) ? <Link href={s.href}>{text}</Link> : text
  })
}

/** Lines of running text at a fixed width, each after `first` on its first row and `rest` below. */
function flowing(ui: Table, text: string, width: number, ink: Ink, first: RenderElement | string = '', rest = ''): RenderElement[] {
  return wrap(pills(inline(text)), width - cells(rest)).map((l, i) => <ui.Text color={ink.color ?? P.soft}>{i === 0 ? first : rest}{runs(ui, l, ink)}</ui.Text>)
}

export function prose(ui: Table, text: string, width: number, ink: Ink = {}): RenderElement {
  const { Box, Markdown, Text } = ui
  return (
    <Box flexDirection="column" rowGap={1}>
      {pieces(text).map(p => {
        if (p.kind === 'raw') return <Markdown text={p.text} />
        if (p.kind === 'lines') return <Box flexDirection="column">{p.text.split('\n').flatMap(l => flowing(ui, l, width, ink))}</Box>
        const side = p.items.map(i => cells(i.mark)), wide = p.items.map((i, k) => Math.max(...p.items.map((o, j) => (o.depth === i.depth ? side[j]! : 0)), side[k]!))
        return (
          <Box flexDirection="column">
            {p.items.flatMap((i, k) => {
              const before = ' '.repeat(Math.min(i.depth * 3, Math.floor(width / 3))), rest = `${before}${' '.repeat(wide[k]! + 2)}`, isNumber = i.mark !== '•' && i.mark !== ''
              const mark = isNumber ? i.mark.padStart(wide[k]!) : i.mark === '' ? ' '.repeat(wide[k]!) : i.depth % 2 === 0 ? '●' : '○'
              return flowing(ui, i.text, width, ink, <Text>{before}<Text bold={isNumber} color={i.depth % 2 === 0 ? P.accent : P.accent2}>{mark}</Text>{'  '}</Text>, rest)
            })}
          </Box>
        )
      })}
    </Box>
  )
}

/** A line down the whole left side: the text is longer than any card and cut by a box that is as high as its neighbour.
 *  An absolute box itself would leak below the card while its top is scrolled out of view, so only what it holds is one.
 *  shortcut: 400 rows, more when a single card gets taller */
export function edgeLine(ui: Table, sign: string, color: string): RenderElement {
  const { Box, Text } = ui
  return <Box width={1} flexShrink={0} overflow="hidden"><Box position="absolute" top={0} left={0} width={1}><Text color={color}>{`${sign}\n`.repeat(400)}</Text></Box></Box>
}

/** A filled area with soft rims, half a row of it above and below; in the light look an outline of the same size. */
export function area(ui: Table, width: number, ground: string, body: RenderElement, edge = ground): RenderElement {
  const { Box, Text } = ui
  if (isLight()) return <Box flexDirection="column" borderStyle="round" borderColor={edge === ground ? P.line : edge} paddingX={1} width={width}>{body}</Box>
  const rim = (sign: string, half: string) => <Text><Text color={edge}>{edge === ground ? sign : half}</Text><Text color={ground}>{sign.repeat(width - 1)}</Text></Text>
  return (
    <Box flexDirection="column" width={width}>
      {rim('▄', '▖')}
      <Box width={width} backgroundColor={ground}>
        {edge === ground ? <Text> </Text> : edgeLine(ui, '▌', edge)}
        <Box width={width - 1} paddingLeft={1} paddingRight={2} flexDirection="column">{body}</Box>
      </Box>
      {rim('▀', '▘')}
    </Box>
  )
}

function grid(ui: Table, b: Block & { kind: 'table' }, width: number): RenderElement | undefined {
  const { Box, Text } = ui
  const rows = b.rows.map((row, r) => row.map(c => { const v = r > 0 ? verdict(c) : undefined; return { v, list: v ? [{ text: v.icon + v.word }] : pills(inline(c)) } }))
  const natural = b.align.map((_, k) => Math.max(1, ...rows.map(r => cells(plainOf(r[k]!.list)))))
  const least = b.align.map((_, k) => Math.max(3, ...rows.map(r => Math.min(18, Math.max(...plainOf(r[k]!.list).split(/\s+/).map(cells))))))
  const w = columnsFor(natural, least, width - b.align.length * 3)
  if (w === undefined) return undefined
  const laid = rows.map(row => row.map((c, k) => ({ v: c.v, lines: wrap(c.list, w[k]!) })))
  const full = w.reduce((a, n) => a + n + 3, 0), light = isLight(), out: RenderElement[] = light ? [] : [<Text color={P.raised}>{'▄'.repeat(full)}</Text>]
  laid.forEach((row, r) => {
    if (r > 1) out.push(<Text color={P.line}>{'─'.repeat(full)}</Text>)
    const high = Math.max(...row.map(c => c.lines.length))
    for (let i = 0; i < high; i++) out.push(
      <Text wrap="truncate-end" {...(r === 0 && !light ? { backgroundColor: P.raised } : {})}>{row.map((c, k) => {
        const l = c.lines[i] ?? [], free = w[k]! - cells(plainOf(l)), before = b.align[k] === 'right' ? free : b.align[k] === 'center' ? Math.floor(free / 2) : 0
        const body = c.v ? <Text bold color={c.v.color}>{plainOf(l)}</Text> : runs(ui, l, r === 0 ? { color: P.text, bold: true, ground: P.raised } : k === 0 ? { color: P.text } : {})
        return <Text>{' '.repeat(before + 1)}{body}{' '.repeat(free - before + 2)}</Text>
      })}</Text>,
    )
    if (r === 0) out.push(light ? <Text color={P.dim}>{'─'.repeat(full)}</Text> : <Text color={P.raised}>{'▀'.repeat(full)}</Text>)
  })
  return <Box flexDirection="column">{out}</Box>
}

const tidy = (source: string) => source.replace(/[^\S\n\t]+$/gm, '').replace(/[\x00-\x08\x0b-\x1f]/g, '')

function part(ui: Table, b: Block, width: number, extra: Extra, isOpen: boolean): RenderElement {
  const { Box, Code, Markdown, Text } = ui
  switch (b.kind) {
    case 'text': return prose(ui, b.text, width)
    case 'rule': return <Text color={P.line}>{'─'.repeat(width)}</Text>
    case 'image': return extra.image(b.alt, b.path)
    case 'head': {
      const lines = wrap(inline(b.text), width - 3)
      if (b.level > 2) return <Box flexDirection="column">{lines.map(l => <Text bold color={isLight() ? P.accent : P.accent2}>{l.map(s => s.text).join('')}</Text>)}</Box>
      if (isLight()) return <Box flexDirection="column">{lines.map(l => <Text bold color={P.accent}>{l.map(s => s.text).join('')}</Text>)}<Text color={P.line}>{'─'.repeat(Math.max(...lines.map(l => cells(plainOf(l)))))}</Text></Box>
      // The first two levels stand on a band of their own, the nearest a terminal comes to large type.
      return (
        <Box flexDirection="column">
          <Text color={P.raised}>{'▄'.repeat(width)}</Text>
          {lines.map(l => { const t = l.map(s => s.text).join(''); return <Text bold backgroundColor={P.raised} color={b.level === 1 ? P.accent : P.text}><Text color={P.accent}>▌ </Text>{t}{' '.repeat(Math.max(0, width - 2 - cells(t)))}</Text> })}
          <Text color={P.raised}>{'▀'.repeat(width)}</Text>
        </Box>
      )
    }
    case 'table': return grid(ui, b, width) ?? <Markdown text={[b.rows[0]!, b.align.map(() => '---'), ...b.rows.slice(1)].map(r => `| ${r.map(c => c.replace(/\|/g, '\\|')).join(' | ')} |`).join('\n')} />
    case 'todo': return <Box flexDirection="column">{b.items.flatMap(i => { const pad = ' '.repeat(i.depth * 2); return flowing(ui, i.text, width, { color: i.isDone ? P.dim : P.soft }, <Text color={i.isDone ? 'success' : P.dim}>{pad}{i.isDone ? ICON.aufgabe : ICON.offen}{'  '}</Text>, `${pad}   `) })}</Box>
    case 'quote': {
      const note = NOTE[b.type]
      if (note) return area(ui, width, P.raised, <Box flexDirection="column"><Text bold color={note.color}>{note.icon} {t(note.title)}</Text>{prose(ui, b.text, width - 4, { ground: P.raised })}</Box>, note.color)
      return <Box flexDirection="column">{b.text.split('\n').flatMap(l => wrap(pills(inline(l)), width - 3)).map(l => <Text><Text color={P.accent2}>▎ </Text><Text italic>{runs(ui, l, { color: P.dim })}</Text></Text>)}</Box>
    }
    case 'code': {
      if (isOpen && /^(bars|line|columns|mermaid)$/.test(b.lang)) return <Text color={P.accent}>{ICON.stift} <Text color={P.dim}>{t('drawing …')}</Text></Text>
      if (b.lang === 'columns') {
        const texts = b.source.split(/^\s*-{3,}\s*$/m).map(p => p.trim()).filter(Boolean), each = Math.floor((width - (texts.length - 1)) / texts.length), isWide = each >= 24
        if (texts.length >= 2 && texts.length <= 6) return <Box flexDirection={isWide ? 'row' : 'column'} columnGap={1}>{texts.map(t => { const w = isWide ? each : width; return area(ui, w, P.raised, inside(ui, partsOf(t), w - 4, extra, false)) })}</Box>
      }
      const picture = drawing(ui, b.lang, b.source, width)
      if (picture) return picture
      const isDiff = b.lang === 'diff' && /^@@ /m.test(b.source)
      return area(ui, width, P.raised, (
        <Box flexDirection="column">
          <Box justifyContent="space-between"><Text color={P.dim}>{b.lang || 'text'}</Text>{isOpen ? <Text color={P.accent}>{ICON.stift}</Text> : extra.copy(b.source)}</Box>
          <Text> </Text>
          {b.source.trim() === '' ? <Text color={P.dim}>{isOpen ? '…' : t('empty')}</Text> : <Code source={tidy(b.source)} {...(b.lang ? { language: b.lang } : {})} {...(isDiff ? { format: 'diff' as const } : {})} />}
        </Box>
      ))
    }
  }
}

const isArea = (b: Block) => (b.kind === 'code' && !/^(bars|line|mermaid)$/.test(b.lang)) || (b.kind === 'head' && b.level < 3 && !isLight()) || (b.kind === 'quote' && NOTE[b.type] !== undefined)
/** Blank rows between two parts: a soft rim already is half a row of air, and a heading belongs to what follows it. */
const gap = (a: Block | undefined, b: Block) => (a === undefined || a.kind === 'head' ? 0 : b.kind === 'head' ? 1 : isArea(a) || isArea(b) || (b.kind === 'table' && !isLight()) ? 0 : 1)

function inside(ui: Table, parts: Block[], width: number, extra: Extra, isLive: boolean): RenderElement {
  return <ui.Box flexDirection="column">{parts.map((b, i) => <ui.Box flexDirection="column" marginTop={gap(parts[i - 1], b)}>{part(ui, b, width, extra, isLive && i === parts.length - 1)}</ui.Box>)}</ui.Box>
}

/** How wide a card is in a chat of this width. */
export const cardWidth = (columns: number) => Math.min(96, Math.max(24, columns - 3))

/** As wide as its longest line where a reply is running text alone, so that a short answer is a small bubble. */
const snug = (parts: Block[]) => (parts.every(b => b.kind === 'text') ? Math.max(32, ...parts.flatMap(b => (b as Block & { kind: 'text' }).text.split('\n').map(l => cells(plainOf(pills(inline(l)))) + (/^\s*([-*+]|\d+[.)])\s/.test(l) ? 8 : 4)))) : Infinity)

/** A whole block of a reply; `head` stands above its first part. */
export function card(ui: Table, parts: Block[], width: number, extra: Extra, head?: RenderElement, isLive = false): RenderElement {
  const room = isLight() ? Math.min(width, snug(parts)) : width
  return area(ui, room, P.surface, <ui.Box flexDirection="column">{head}{inside(ui, parts, room - 4, extra, isLive)}</ui.Box>, isLight() ? P.accent2 : P.accent)
}

/** What the person said: a bubble in the accent. */
export function bubble(ui: Table, width: number, lines: string[]): RenderElement {
  return area(ui, width, isLight() ? P.surface : P.accent, <ui.Text bold={lines.length === 1 && !isLight()} color={isLight() ? P.text : P.on}>{lines.map(l => l + '\u00a0'.repeat(Math.max(0, width - 4 - cells(l)))).join('\n')}</ui.Text>, P.accent)
}
