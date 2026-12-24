// Splits a reply into the parts that get a drawing of their own. Whatever it does not know stays markdown, word for word.
import { cells } from './ui'

export type Align = 'left' | 'right' | 'center'
export type Block =
  | { kind: 'text'; text: string }
  | { kind: 'head'; level: number; text: string }
  | { kind: 'table'; align: Align[]; rows: string[][] }
  | { kind: 'todo'; items: { isDone: boolean; text: string; depth: number }[] }
  | { kind: 'quote'; type: string; text: string }
  | { kind: 'code'; lang: string; source: string }
  | { kind: 'image'; alt: string; path: string }
  | { kind: 'rule' }

const RULE = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/

/** The cells of a table row; a pipe inside `code` or behind a backslash belongs to its cell. */
export function cellsOf(line: string): string[] {
  const out: string[] = []
  let cell = '', isCode = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!
    if (c === '\\' && line[i + 1] === '|') { cell += '|'; i++; continue }
    if (c === '`') isCode = !isCode
    if (c === '|' && !isCode) { out.push(cell.trim()); cell = '' } else cell += c
  }
  out.push(cell.trim())
  if (line.trimStart().startsWith('|')) out.shift()
  if (/\|\s*$/.test(line) && out.at(-1) === '') out.pop()
  return out
}

export function blocks(text: string): Block[] {
  const lines = text.replace(/\r/g, '').split('\n'), out: Block[] = []
  let plain: string[] = []
  const flush = () => {
    const t = plain.join('\n').replace(/^\n+|\s+$/g, '')
    if (t !== '') out.push({ kind: 'text', text: t })
    plain = []
  }
  const push = (b: Block) => { flush(); out.push(b) }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const fence = /^( {0,3})(`{3,}|~{3,})\s*([^`]*)$/.exec(line)
    // Code that belongs to a list item stays with its list, whole, for markdown to draw.
    const held = /^(?: {4,}|\s*(?:[-*+]|\d{1,9}[.)])\s+)(`{3,}|~{3,})[^`]*$/.exec(line)
    if (held) {
      const end = lines.findIndex((l, j) => j > i && l.trim().startsWith(held[1]!) && /^[`~]+$/.test(l.trim())), stop = end < 0 ? lines.length - 1 : end
      plain.push(...lines.slice(i, stop + 1))
      i = stop
      continue
    }
    if (fence) {
      const end = lines.findIndex((l, j) => j > i && l.trim().startsWith(fence[2]!) && /^[`~]+$/.test(l.trim()))
      const stop = end < 0 ? lines.length : end
      push({ kind: 'code', lang: fence[3]!.trim().split(/\s+/)[0]!.toLowerCase(), source: lines.slice(i + 1, stop).map(l => (l.startsWith(fence[1]!) ? l.slice(fence[1]!.length) : l)).join('\n') })
      i = stop
      continue
    }
    const head = /^(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/.exec(line)
    if (head) { push({ kind: 'head', level: head[1]!.length, text: head[2]! }); continue }
    if (line.includes('|') && RULE.test(lines[i + 1] ?? '') && lines[i + 1]!.includes('-') && cellsOf(line).length === cellsOf(lines[i + 1]!).length && cellsOf(line).length > 1) {
      const align = cellsOf(lines[i + 1]!).map((c): Align => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : 'left'))
      const rows = [cellsOf(line)]
      let j = i + 2
      for (; j < lines.length && lines[j]!.includes('|') && lines[j]!.trim() !== ''; j++) { const c = cellsOf(lines[j]!); rows.push(align.map((_, k) => (k === align.length - 1 ? c.slice(k).join(' | ') : c[k] ?? ''))) }
      push({ kind: 'table', align, rows })
      i = j - 1
      continue
    }
    if (/^\s*[-*+]\s+\[[ xX]\]\s+/.test(line)) {
      const items: { isDone: boolean; text: string; depth: number }[] = []
      let j = i
      for (; j < lines.length; j++) {
        const m = /^(\s*)[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(lines[j]!)
        if (m) items.push({ isDone: m[2] !== ' ', text: m[3]!, depth: Math.floor(m[1]!.length / 2) })
        else if (/^\s{2,}\S/.test(lines[j]!) && !/^\s*(([-*+]|\d+\.)\s|`{3}|~{3})/.test(lines[j]!)) items.at(-1)!.text += ` ${lines[j]!.trim()}`
        else break
      }
      push({ kind: 'todo', items })
      i = j - 1
      continue
    }
    if (/^ {0,3}>/.test(line)) {
      let j = i
      while (j < lines.length && /^ {0,3}>/.test(lines[j]!)) j++
      const inner = lines.slice(i, j).map(l => l.replace(/^ {0,3}> ?/, '')), type = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i.exec(inner[0]!)?.[1]?.toUpperCase() ?? ''
      push({ kind: 'quote', type, text: (type ? inner.slice(1) : inner).join('\n').trim() })
      i = j - 1
      continue
    }
    const image = /^\s*!\[([^\]]*)\]\(<?([^)>]+?)>?\)\s*$/.exec(line)
    if (image && !/^(https?|data):/i.test(image[2]!)) { push({ kind: 'image', alt: image[1]!, path: image[2]! }); continue }
    // Three dashes right under a line of text make that line a heading, which markdown draws itself.
    if (/^ {0,3}([-*_])(\s*\1){2,}\s*$/.test(line) && (plain.at(-1) ?? '').trim() === '') { push({ kind: 'rule' }); continue }
    plain.push(line)
  }
  flush()
  return out
}

export type Piece =
  | { kind: 'lines'; text: string }
  | { kind: 'list'; items: { depth: number; mark: string; text: string }[] }
  | { kind: 'raw'; text: string }

const ITEM = /^(\s*)([-*+•]|\d{1,9}[.)])\s+(.*)$/
/** Marks only markdown itself draws right: code by indent, underlined headings, notes and link targets, tags. */
const RAW = /^( {4,}|\t)\S|^ {0,3}(={2,}|-{2,})\s*$|^ {0,3}\[[^\]]+\]:|\[\^|^\s*<\/?[a-z][^>]*>/im

/** Paragraphs and lists of a plain part; one with a mark unknown here stays markdown as a whole. */
export function pieces(text: string): Piece[] {
  const out: Piece[] = []
  let list: { depth: number; mark: string; text: string }[] | undefined, isGap = true, outer: number[] = []
  let raw = false
  for (const line of text.replace(/\t/g, '    ').split('\n')) {
    if (line.trim() === '') { isGap = true; continue }
    raw ||= /^\s*(?:(?:[-*+]|\d{1,9}[.)])\s+)?(`{3,}|~{3,})/.test(line)
    const m = ITEM.exec(line), indent = line.length - line.trimStart().length
    if (m && (list !== undefined || indent < 4)) {
      if (list === undefined) { list = []; outer = []; out.push({ kind: 'list', items: list }) }
      while (outer.length > 0 && indent < outer.at(-1)!) outer.pop()
      if (outer.length === 0 || indent > outer.at(-1)! + 1) outer.push(indent)
      list.push({ depth: outer.length - 1, mark: /\d/.test(m[2]!) ? m[2]! : '•', text: m[3]! })
    } else if (list !== undefined && (indent > 1 || !isGap)) {
      // Text that belongs to the item above: after a gap a line of its own, else its next words.
      if (isGap) list.push({ depth: Math.max(0, outer.length - 1), mark: '', text: line.trim() })
      else list.at(-1)!.text += ` ${line.trim()}`
    } else {
      list = undefined
      const last = out.at(-1)
      raw ||= RAW.test(line)
      if (last?.kind === 'lines' && !isGap) last.text += `\n${line.trimEnd()}`
      else out.push({ kind: 'lines', text: line.trimEnd() })
    }
    isGap = false
  }
  return raw ? [{ kind: 'raw', text }] : out
}

/** Text that is still being written: marks its last line leaves open are closed, half a mark is held back. */
export function mend(text: string): string {
  if ((text.match(/^ {0,3}(`{3,}|~{3,})/gm) ?? []).length % 2 === 1) return text
  // A table shows from the rule under its header on: before that nobody can tell it from text.
  const rows = /(?:^|\n)((?:[ \t]*\|[^\n]*(?:\n|$))+)$/.exec(text)?.[1]
  if (rows !== undefined && !rows.split('\n').slice(1, -1).some(l => RULE.test(l))) return text.slice(0, text.length - rows.length)
  const at = text.lastIndexOf('\n') + 1
  let line = text.slice(at).replace(/^\s*([-+*]|#{1,6}|>|\d+[.)]?|`{1,3})\s*$/, '').replace(/!?\[([^\]]*)(\](\([^)]*)?)?$/, '$1').replace(/[*_`~]+$/, '')
  if ((line.match(/`/g) ?? []).length % 2 === 1) line += '`'
  const bare = line.replace(/`[^`]*`/g, '')
  if ((bare.match(/~~/g) ?? []).length % 2 === 1) line += '~~'
  if ((bare.match(/\*\*/g) ?? []).length % 2 === 1) line += '**'
  else if (/(?<![\w*])\*[^*\s][^*]*$/.test(bare)) line += '*'
  return text.slice(0, at) + line
}

export type Span = { text: string; bold?: true; italic?: true; code?: true; strike?: true; href?: string; file?: true }

const INLINE = /(?<!\w)((?:[A-Za-z]:|\\)\\[^\s*`"<>|]+)|(\\[\\`*_{}[\]()#+!|~>]|(?<![A-Za-z_])\\[.\-])|(https?:\/\/[^\s<>"'`]*[^\s<>"'`.,;:!?)\]*_])|(`+)([\s\S]*?[^`])\4(?!`)|\*\*(?=\S)([\s\S]+?)(?<=\S)\*\*|(?<!\w)__(?=\S)([\s\S]+?)(?<=\S)__(?!\w|\.\w|\()|~~([\s\S]+?)~~|\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)|(?<![\w*])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\w*])|(?<![\w_])_([^_\s](?:[^_]*[^_\s])?)_(?!\w)/g

const FILE = /(?<![\w@/.])(?:[\w-]+[\\/])*[\w.-]*\w\.(?:[cm]?[jt]sx?|json|md|css|html?|py|rs|go|java|kt|cs|cpp|php|rb|sh|ps1|sql|ya?ml|toml|env|txt|csv|png|jpe?g|svg|lua|luau|swift|vue)\b/g

/** Bold, italic, code, struck and linked runs of one line. */
export function inline(text: string): Span[] {
  const out: Span[] = []
  const plain = (t: string) => {
    let from = 0
    const push = (part: string, isFile: boolean) => { if (part !== '') out.push({ text: part, ...(isFile ? { file: true as const } : {}) }) }
    for (const f of t.matchAll(FILE)) {
      if (/^(node|next|nuxt|vue|react|three|express|d3|chart|alpine)\.js$/i.test(f[0])) continue
      push(t.slice(from, f.index), false); push(f[0], true); from = f.index + f[0].length }
    push(t.slice(from), false)
  }
  const inside = (t: string, style: Partial<Span>) => { for (const s of inline(t)) out.push({ ...s, ...style }) }
  let last = 0
  for (const m of text.matchAll(INLINE)) {
    plain(text.slice(last, m.index))
    if (m[1] !== undefined) out.push({ text: m[1] })
    else if (m[2] !== undefined) out.push({ text: m[2].slice(1) })
    else if (m[3] !== undefined) out.push({ text: m[3], href: m[3] })
    else if (m[5] !== undefined) out.push({ text: m[5].trim(), code: true })
    else if (m[6] !== undefined || m[7] !== undefined) inside((m[6] ?? m[7])!, { bold: true })
    else if (m[8] !== undefined) inside(m[8], { strike: true })
    else if (m[9] !== undefined) inside(m[9], { href: m[10]! })
    else inside((m[11] ?? m[12])!, { italic: true })
    last = m.index + m[0].length
  }
  plain(text.slice(last))
  return out
}

export const plainOf = (spans: Span[]) => spans.map(s => s.text).join('')

/** Breaks runs into lines of at most `width` cells, at blanks where there are any. */
export function wrap(spans: Span[], width: number): Span[][] {
  const lines: Span[][] = [[]]
  let used = 0
  const put = (s: Span, text: string) => { lines.at(-1)!.push({ ...s, text }); used += cells(text) }
  const next = () => { lines.push([]); used = 0 }
  for (const s of spans) for (const part of s.text.split(/(\s+)/)) {
    if (part === '') continue
    if (part.trim() === '') { if (used > 0 && used < width) put(s, ' '); continue }
    let word = part
    if (used > 0 && used + cells(word) > width) next()
    while (cells(word) > width) {
      let n = 0, size = 0
      for (const ch of word) { if (size + cells(ch) > width) break; size += cells(ch); n += ch.length }
      put(s, word.slice(0, Math.max(1, n)))
      word = word.slice(Math.max(1, n))
      next()
    }
    if (word !== '') put(s, word)
  }
  for (const line of lines) if (line.at(-1)?.text === ' ') line.pop()
  return lines
}

/** Column widths that fit into `room`: the widest give way first, never below their longest word unless nothing else helps. */
export function columnsFor(natural: number[], least: number[], room: number): number[] | undefined {
  if (room < natural.length * 3) return undefined
  const w = [...natural]
  for (const floor of [least, natural.map(() => 3)]) {
    while (w.reduce((a, b) => a + b, 0) > room) {
      let widest = -1
      w.forEach((n, i) => { if (n > floor[i]! && (widest < 0 || n > w[widest]!)) widest = i })
      if (widest < 0) break
      w[widest]!--
    }
  }
  return w
}

export type Entry = { label: string; value: number; shown: string }

/** Lines such as "Äpfel: 12,5 %", with an optional title line first; undefined when any line is something else. */
export function entriesOf(source: string): { title: string; entries: Entry[] } | undefined {
  const lines = source.split('\n').map(l => l.trim()).filter(Boolean), entries: Entry[] = []
  let title = ''
  for (const [i, line] of lines.entries()) {
    const m = /^(.*?)\s*[:=|]\s*(-?[\d.,' ]*\d)\s*(\S{0,12})$/.exec(line.replace(/^["']|["'](?=\s*[:=])/g, ''))
    if (!m || m[1] === '') { if (i === 0) { title = line.replace(/^(#+|title:?)\s*/i, '').replace(/:$/, ''); continue } return undefined }
    // The last separator is the decimal one, unless exactly three digits follow it.
    const raw = m[2]!.replace(/[' ]/g, ''), cut = Math.max(raw.lastIndexOf(','), raw.lastIndexOf('.')), tail = raw.length - cut - 1
    const isWhole = cut < 0 || (tail === 3 && !(raw.includes(',') && raw.includes('.')))
    const value = Number(isWhole ? raw.replace(/[.,]/g, '') : `${raw.slice(0, cut).replace(/[.,]/g, '')}.${raw.slice(cut + 1)}`)
    if (!Number.isFinite(value)) return undefined
    entries.push({ label: m[1]!, value, shown: `${m[2]!.trim()}${m[3] ? ` ${m[3]}` : ''}` })
  }
  return entries.length > 0 && entries.length <= 60 ? { title, entries } : undefined
}
