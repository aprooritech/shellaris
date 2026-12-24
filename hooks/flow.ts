// Flowcharts in mermaid's words as boxes and lines of characters, laid out in layers from top to bottom.
import { cells } from './ui'

type Edge = { from: string; to: string; label: string; isDotted: boolean; hasHead: boolean }
type Node = { id: string; label: string; isChoice: boolean }
export type Flow = { isSideways: boolean; nodes: Map<string, Node>; edges: Edge[] }
/** One cell: its character and which ink it takes. */
export type Ink = 'line' | 'quiet' | 'box' | 'choice' | 'text' | 'note'
export type Picture = { rows: { text: string; ink: Ink }[][]; back: string[] }

const SHAPE = /^([\w-]+)\s*(?:\(\(([\s\S]*?)\)\)|\(\[([\s\S]*?)\]\)|\[\[([\s\S]*?)\]\]|\[\(([\s\S]*?)\)\]|\[([\s\S]*?)\]|\(([\s\S]*?)\)|\{\{([\s\S]*?)\}\}|\{([\s\S]*?)\}|>([\s\S]*?)\])?/
// A link with its words inside (-- so -->), else a plain one (-->, ---, -.->, ==>); either may carry |words| behind it.
const LINK = /^\s*<?(?:(--|==|-\.)\s*([^\s>|.=-][^>|]*?)\s*(-{1,}>|={1,}>|\.{1,}->|-{2,}|={2,}|\.{1,}-)|(-{2,}>?|={2,}>?|-\.{1,}->?))\s*(?:\|([^|]*)\|)?\s*/

/** Nodes and edges; undefined for any other kind of diagram, or one with nothing to draw. */
export function parseFlow(source: string): Flow | undefined {
  const lines = source.split(/\n|;/).map(l => l.trim()).filter(l => l !== '' && !l.startsWith('%%'))
  const head = /^(?:flowchart|graph)\b\s*(\w+)?/i.exec(lines[0] ?? '')
  if (!head) return undefined
  const nodes = new Map<string, Node>(), edges: Edge[] = []
  const clean = (t: string) => t.trim().replace(/^["']|["']$/g, '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')
  const take = (text: string): { ids: string[]; rest: string } | undefined => {
    const ids: string[] = []
    let rest = text
    for (;;) {
      const m = SHAPE.exec(rest)
      if (!m) return undefined
      const label = m.slice(2).find(x => x !== undefined), old = nodes.get(m[1]!)
      nodes.set(m[1]!, { id: m[1]!, label: label === undefined ? old?.label ?? m[1]! : clean(label), isChoice: m[9] !== undefined || (old?.isChoice ?? false) })
      ids.push(m[1]!)
      rest = rest.slice(m[0].length).replace(/^:::\w+/, '').trimStart()
      if (!rest.startsWith('&')) return { ids, rest }
      rest = rest.slice(1).trimStart()
    }
  }
  for (const line of lines.slice(1)) {
    if (/^(subgraph|end|style|classDef|class|click|linkStyle|direction)\b/.test(line)) continue
    let part = take(line)
    if (!part) return undefined
    while (part.rest !== '') {
      const m: RegExpExecArray | null = LINK.exec(part.rest)
      if (!m || m[0].trim() === '') return undefined
      const to = take(part.rest.slice(m[0].length))
      if (!to) return undefined
      const mark = `${m[1] ?? ''}${m[3] ?? ''}${m[4] ?? ''}`
      for (const a of part.ids) for (const b of to.ids) edges.push({ from: a, to: b, label: clean(m[5] ?? m[2] ?? ''), isDotted: mark.includes('.'), hasHead: mark.includes('>') })
      part = to
    }
  }
  return nodes.size > 0 && nodes.size <= 40 ? { isSideways: /^(LR|RL)$/i.test(head[1] ?? ''), nodes, edges } : undefined
}

const JOIN: Record<number, string> = { 1: '│', 2: '│', 3: '│', 4: '─', 8: '─', 12: '─', 5: '╯', 9: '╰', 6: '╮', 10: '╭', 7: '┤', 11: '├', 13: '┴', 14: '┬', 15: '┼' }

/** Words broken into lines of at most `max` cells. */
function lay(label: string, max: number): string[] {
  const out = ['']
  for (const word of label.split(' ')) {
    if (out.at(-1) !== '' && cells(out.at(-1)!) + 1 + cells(word) > max) out.push('')
    out[out.length - 1] = out.at(-1) === '' ? word : `${out.at(-1)} ${word}`
  }
  return out
}

type Box = { id: string; lines: string[]; isChoice: boolean; w: number; x: number }

export function drawFlow(flow: Flow, width: number): Picture | undefined {
  for (const max of [26, 16, 11]) {
    const done = attempt(flow, width, max)
    if (done) return done
  }
  return undefined
}

function attempt(flow: Flow, width: number, max: number): Picture | undefined {
  // An edge that leads back up is told in words under the picture instead of being drawn.
  const state = new Map<string, 1 | 2>(), forward: Edge[] = [], back: string[] = []
  const name = (id: string) => flow.nodes.get(id)!.label
  const visit = (id: string) => {
    state.set(id, 1)
    for (const e of flow.edges) if (e.from === id) {
      if (state.get(e.to) === 1) back.push(`↺ ${name(e.from)} → ${name(e.to)}${e.label ? `: ${e.label}` : ''}`)
      else { forward.push(e); if (!state.has(e.to)) visit(e.to) }
    }
    state.set(id, 2)
  }
  for (const id of flow.nodes.keys()) if (!state.has(id) && !flow.edges.some(e => e.to === id && e.from !== id)) visit(id)
  for (const id of flow.nodes.keys()) if (!state.has(id)) visit(id)

  const layer = new Map([...flow.nodes.keys()].map(id => [id, 0]))
  for (let n = 0; n < flow.nodes.size; n++) for (const e of forward) layer.set(e.to, Math.max(layer.get(e.to)!, layer.get(e.from)! + 1))
  const layers: Box[][] = Array.from({ length: Math.max(...layer.values()) + 1 }, () => [])
  for (const n of flow.nodes.values()) { const lines = lay(n.label, max); layers[layer.get(n.id)!]!.push({ id: n.id, lines, isChoice: n.isChoice, w: Math.max(...lines.map(cells)) + 4, x: 0 }) }
  if (flow.isSideways && layers.every(l => l.length === 1)) { const row = chain(layers.map(l => l[0]!), forward, back, width); if (row) return row }

  // A long edge passes each layer between as a place of its own, one cell wide.
  type Step = { from: string; to: string; edge: Edge; isLast: boolean }
  const steps: Step[] = []
  forward.forEach((edge, k) => {
    let from = edge.from
    for (let l = layer.get(edge.from)! + 1; l < layer.get(edge.to)!; l++) { const id = `${k}~${l}`; layers[l]!.push({ id, lines: [], isChoice: false, w: 1, x: 0 }); steps.push({ from, to: id, edge, isLast: false }); from = id }
    steps.push({ from, to: edge.to, edge, isLast: true })
  })
  const at = new Map(layers.flat().map(b => [b.id, b])), mid = (b: Box) => b.x + (b.w - 1) / 2
  const pull = (b: Box) => { const near = steps.flatMap(s => (s.from === b.id ? [at.get(s.to)!] : s.to === b.id ? [at.get(s.from)!] : [])); return near.length === 0 ? mid(b) : near.reduce((n, o) => n + mid(o), 0) / near.length }
  const pack = (row: Box[]) => { let x = 0; for (const b of row) { b.x = x; x += b.w + 3 } }
  layers.forEach(pack)
  for (let n = 0; n < 6; n++) for (const row of n % 2 ? [...layers].reverse() : layers) { const want = new Map(row.map(b => [b, pull(b)])); row.sort((a, b) => want.get(a)! - want.get(b)!); pack(row) }
  for (let n = 0; n < 12; n++) for (const row of n % 2 ? [...layers].reverse() : layers) {
    const want = row.map(b => pull(b) - (b.w - 1) / 2), left: number[] = [], right: number[] = []
    row.forEach((b, i) => { left[i] = i === 0 ? want[i]! : Math.max(want[i]!, left[i - 1]! + row[i - 1]!.w + 3) })
    for (let i = row.length - 1; i >= 0; i--) right[i] = i === row.length - 1 ? want[i]! : Math.min(want[i]!, right[i + 1]! - row[i]!.w - 3)
    row.forEach((b, i) => { b.x = (left[i]! + right[i]!) / 2 })
  }
  const low = Math.min(...layers.flat().map(b => b.x))
  for (const b of layers.flat()) b.x = Math.round(b.x - low)
  for (const row of layers) row.forEach((b, i) => { if (i > 0) b.x = Math.max(b.x, row[i - 1]!.x + row[i - 1]!.w + 2) })
  const wide = Math.max(...layers.flat().map(b => b.x + b.w))
  if (wide > width) return undefined

  const grid: { ch: string; ink: Ink; mask: number }[][] = []
  const cell = (x: number, y: number) => { while (grid.length <= y) grid.push(Array.from({ length: wide }, () => ({ ch: ' ', ink: 'line' as Ink, mask: 0 }))); return grid[y]![x]! }
  const write = (x: number, y: number, text: string, ink: Ink) => { for (const ch of text) { if (x < wide) { const c = cell(x, y); c.ch = ch; c.ink = ink; c.mask = 0 } x += Math.max(1, cells(ch)) } }
  const line = (x0: number, y0: number, x1: number, y1: number, ink: Ink) => {
    const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0)
    for (let x = x0, y = y0; ; x += dx, y += dy) {
      const c = cell(x, y)
      if (x !== x0 || y !== y0) c.mask |= dy > 0 ? 1 : dy < 0 ? 2 : dx > 0 ? 4 : 8
      if (x !== x1 || y !== y1) c.mask |= dy > 0 ? 2 : dy < 0 ? 1 : dx > 0 ? 8 : 4
      if (c.ink !== 'line') c.ink = ink
      if (ink === 'line') c.ink = 'line'
      if (x === x1 && y === y1) break
    }
  }
  let y = 0
  const notes: (() => void)[] = []
  layers.forEach((row, l) => {
    const high = Math.max(...row.map(b => b.lines.length), 1) + 2
    for (const b of row) {
      const cx = Math.floor(mid(b))
      if (b.lines.length === 0) { line(cx, y, cx, y + high - 1, 'line'); continue }
      const ink: Ink = b.isChoice ? 'choice' : 'box', pad = Math.floor((high - 2 - b.lines.length) / 2)
      write(b.x, y, b.isChoice ? `◆${'─'.repeat(b.w - 2)}◆` : `╭${'─'.repeat(b.w - 2)}╮`, ink)
      for (let i = 0; i < high - 2; i++) {
        const t = b.lines[i - pad] ?? '', side = Math.floor((b.w - 2 - cells(t)) / 2)
        write(b.x, y + 1 + i, '│', ink); write(b.x + 1, y + 1 + i, ' '.repeat(b.w - 2), 'text'); write(b.x + 1 + side, y + 1 + i, t, 'text'); write(b.x + b.w - 1, y + 1 + i, '│', ink)
      }
      write(b.x, y + high - 1, b.isChoice ? `◆${'─'.repeat(b.w - 2)}◆` : `╰${'─'.repeat(b.w - 2)}╯`, ink)
    }
    y += high
    if (l === layers.length - 1) return
    // Every place that sends lines down gets a level of its own where they would lie over another's.
    const out = row.map(b => ({ b, to: steps.filter(s => s.from === b.id) })).filter(o => o.to.length > 0)
    const tracks: [number, number][][] = [], level = new Map<Box, number>()
    for (const { b, to } of out) {
      const xs = [mid(b), ...to.map(s => mid(at.get(s.to)!))].map(Math.floor), span: [number, number] = [Math.min(...xs), Math.max(...xs)]
      let k = tracks.findIndex(t => t.every(([a, z]) => span[1] < a - 1 || span[0] > z + 1))
      if (k < 0) { k = tracks.length; tracks.push([]) }
      if (span[0] === span[1]) { level.set(b, 0); continue }
      tracks[k]!.push(span); level.set(b, k)
    }
    const hasLabel = out.some(o => o.to.some(s => s.isLast && s.edge.label)), gap = tracks.length + 1 + (hasLabel ? 1 : 0)
    for (const { b, to } of out) for (const s of to) {
      const t = at.get(s.to)!, x0 = Math.floor(mid(b)), x1 = Math.floor(mid(t)), turn = y + level.get(b)!, ink: Ink = s.edge.isDotted ? 'quiet' : 'line'
      if (x0 === x1) line(x0, y, x0, y + gap - 1, ink)
      else { if (turn > y) line(x0, y, x0, turn, ink); else cell(x0, y).mask |= 1; line(x0, turn, x1, turn, ink); line(x1, turn, x1, y + gap - 1, ink) }
      const end = y + gap - 1
      if (s.isLast) notes.push(() => {
        if (s.edge.hasHead) write(x1, end, '▼', ink)
        if (s.edge.label) { let room = 0; while (x1 + 2 + room < wide + 24 && (x1 + 2 + room >= wide || cell(x1 + 2 + room, end - 1).mask === 0)) room++; const label = cells(s.edge.label) <= room ? s.edge.label : `${s.edge.label.slice(0, Math.max(0, room - 2))}…`; for (const r of grid) while (r.length < Math.min(width, x1 + 2 + cells(label))) r.push({ ch: ' ', ink: 'line', mask: 0 }); let x = x1 + 2; for (const ch of label) { const c = grid[end - 1]![x]; if (c) { c.ch = ch; c.ink = 'note'; c.mask = 0 } x++ } }
      })
    }
    y += gap
  })
  for (const r of grid) for (const c of r) if (c.mask > 0) c.ch = JOIN[c.mask] ?? '┼'
  for (const n of notes) n()
  return { rows: grid.map(runs), back }
}

function runs(row: { ch: string; ink: Ink }[]): { text: string; ink: Ink }[] {
  const out: { text: string; ink: Ink }[] = []
  for (let i = 0; i < row.length; i++) {
    const { ch, ink } = row[i]!, last = out.at(-1)
    if (last && (last.ink === ink || ch === ' ')) last.text += ch
    else out.push({ text: ch, ink })
    if (cells(ch) === 2) i++
  }
  return out
}

/** Steps in one line, side by side, when the room is wide enough. */
function chain(boxes: Box[], edges: Edge[], back: string[], width: number): Picture | undefined {
  const high = Math.max(...boxes.map(b => b.lines.length)) + 2, middle = Math.floor(high / 2)
  const links = boxes.slice(1).map((b, i) => edges.find(e => e.from === boxes[i]!.id && e.to === b.id))
  const gaps = links.map(e => Math.max(5, e?.label ? cells(e.label) + 4 : 0))
  if (boxes.reduce((n, b) => n + b.w, 0) + gaps.reduce((a, b) => a + b, 0) > width) return undefined
  const rows: { text: string; ink: Ink }[][] = Array.from({ length: high }, () => [])
  boxes.forEach((b, i) => {
    const ink: Ink = b.isChoice ? 'choice' : 'box', pad = Math.floor((high - 2 - b.lines.length) / 2), [tl, tr, bl, br] = b.isChoice ? ['◆', '◆', '◆', '◆'] : ['╭', '╮', '╰', '╯']
    for (let r = 0; r < high; r++) {
      if (i > 0) {
        const e = links[i - 1], g = gaps[i - 1]!, inkOf: Ink = e?.isDotted ? 'quiet' : 'line'
        if (r === middle) rows[r]!.push({ text: ` ${'─'.repeat(g - 3)}${e?.hasHead === false ? '─' : '▶'} `, ink: inkOf })
        else if (r === middle - 1 && e?.label) rows[r]!.push({ text: `  ${e.label}`.padEnd(g), ink: 'note' })
        else rows[r]!.push({ text: ' '.repeat(g), ink: 'line' })
      }
      if (r === 0 || r === high - 1) rows[r]!.push({ text: `${r === 0 ? tl : bl}${'─'.repeat(b.w - 2)}${r === 0 ? tr : br}`, ink })
      else { const t = b.lines[r - 1 - pad] ?? '', side = Math.floor((b.w - 2 - cells(t)) / 2); rows[r]!.push({ text: '│', ink }, { text: `${' '.repeat(side)}${t}${' '.repeat(b.w - 2 - side - cells(t))}`, ink: 'text' }, { text: '│', ink }) }
    }
  })
  return { rows, back }
}
