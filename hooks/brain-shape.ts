// The brain picture without a clock: its shape, who sits where, and a small canvas of braille (2 by 4 dots to a cell, one colour to a cell).
import { cells, cut } from './ui'

export type Point = { x: number; y: number }
export type Neuron = { id: string; n: number; name: string; parent?: string; state: 'run' | 'done' | 'fail'; isTool: boolean; doing: string }
export type Run = { text: string; ink?: string; bold?: boolean; under?: boolean }

/** Side view, looking left, in a box of 100 by 84. */
const CEREBRUM = [[3, 40], [4, 29], [9, 19], [17, 11], [28, 5], [40, 2], [52, 1.5], [64, 4], [75, 8], [85, 15], [92, 24], [96, 34], [97, 44], [93, 52], [84, 54], [74, 54], [66, 57], [57, 61], [47, 64], [37, 64.5], [28, 62], [23, 56.5], [24, 51], [17, 50], [9, 48.5], [4.5, 45]]
const CEREBELLUM = [[66, 57.5], [69, 66], [77, 72], [86, 71.5], [93, 65], [94, 57], [91, 53]]
const STEM = [[56, 62], [58, 69], [60, 76], [62, 84], [71, 84], [69.5, 76], [68.5, 68], [67, 61]]
const FOLDS = [
  [[24, 51], [33, 47], [44, 43], [56, 38], [64, 32]],
  [[49, 1.5], [47, 12], [42, 21], [40, 31], [36, 40]],
  [[36, 4], [34, 14], [30, 22], [28, 31]],
  [[62, 4], [60, 14], [55, 22], [54, 30]],
  [[31, 58], [43, 54], [55, 50], [66, 45], [74, 38]],
  [[80, 12], [76, 21], [79, 30]],
  [[96, 40], [87, 42], [80, 47]],
  [[8, 24], [15, 28], [22, 27]],
  [[70, 62], [80, 61], [93, 60]],
  [[73, 67], [81, 66], [91, 65]],
]
/** Names run sideways, so neurons keep this much more distance in that direction. */
const WIDE = 1.5

/** A smooth curve through the points, a step to a dot. */
function smooth(points: number[][], isClosed: boolean, scale: number, ox: number, oy: number): Point[] {
  const n = points.length, out: Point[] = []
  const at = (i: number) => points[isClosed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]!
  for (let i = 0; i < (isClosed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const steps = Math.max(2, Math.ceil(Math.hypot(c[0]! - b[0]!, c[1]! - b[1]!) * scale))
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const v = (k: number) => 0.5 * (2 * b[k]! + (c[k]! - a[k]!) * t + (2 * a[k]! - 5 * b[k]! + 4 * c[k]! - d[k]!) * t * t + (3 * b[k]! - a[k]! - 3 * c[k]! + d[k]!) * t * t * t)
      out.push({ x: ox + v(0) * scale, y: oy + v(1) * scale })
    }
  }
  return out
}

export function isInside(poly: readonly Point[], x: number, y: number): boolean {
  let isIn = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) isIn = !isIn
  }
  return isIn
}

/** The same numbers every time, so the brain never changes its face. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const DOT = [[1, 8], [2, 16], [4, 32], [64, 128]]

/** Dots of one layer share a cell; a higher layer clears the cell for itself, so lines stay crisp where they cross. */
/** Stands in the second cell of a wide sign. */
const REST = '\0'
export class Canvas {
  constructor(
    readonly cols: number, readonly rows: number,
    readonly bits = new Uint8Array(cols * rows), readonly rank = new Uint8Array(cols * rows),
    readonly ink: string[] = new Array(cols * rows).fill(''), readonly glyph: string[] = new Array(cols * rows).fill(''),
    readonly bold = new Uint8Array(cols * rows), readonly under = new Uint8Array(cols * rows),
  ) {}
  copy() { return new Canvas(this.cols, this.rows, this.bits.slice(), this.rank.slice(), this.ink.slice(), this.glyph.slice(), this.bold.slice(), this.under.slice()) }
  /** `rank` is ten times the layer plus who wins the colour within it. */
  dot(x: number, y: number, ink: string, rank: number) {
    const X = Math.round(x), Y = Math.round(y)
    if (X < 0 || Y < 0 || X >= this.cols * 2 || Y >= this.rows * 4) return
    const i = (Y >> 2) * this.cols + (X >> 1), was = this.rank[i]!, layer = Math.floor(rank / 10) - Math.floor(was / 10)
    if (layer < 0) return
    if (layer > 0) this.bits[i] = 0
    this.bits[i]! |= DOT[Y & 3]![X & 1]!
    if (rank >= was) { this.ink[i] = ink; this.rank[i] = rank }
  }
  line(a: Point, b: Point, ink: string, rank: number) {
    const n = Math.max(1, Math.round(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))))
    for (let i = 0; i <= n; i++) this.dot(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, ink, rank)
  }
  text(cx: number, cy: number, text: string, ink: string, isBold = false, isUnder = false) {
    let x = cx
    for (const ch of text) {
      const wide = cells(ch)
      if (x >= 0 && x + wide <= this.cols && cy >= 0 && cy < this.rows) for (let k = 0; k < wide; k++) {
        const i = cy * this.cols + x + k
        this.glyph[i] = k === 0 ? ch : REST; this.ink[i] = ink; this.bold[i] = isBold ? 1 : 0; this.under[i] = isUnder ? 1 : 0; this.rank[i] = 255
      }
      x += wide
    }
  }
  /** Each row as few runs as it can be: a blank takes the colour of what stands before it. */
  runs(): Run[][] {
    const out: Run[][] = []
    for (let y = 0; y < this.rows; y++) {
      const row: Run[] = []
      let last: Run | undefined, isEmpty = true
      for (let i = y * this.cols; i < (y + 1) * this.cols; i++) {
        if (this.glyph[i] === REST) continue
        const ch = this.glyph[i] || (this.bits[i] ? String.fromCharCode(0x2800 + this.bits[i]!) : ' ')
        const ink = this.ink[i]!, bold = this.bold[i] === 1, under = this.under[i] === 1, isBlank = ch === ' ' && !under
        if (last !== undefined && (last.under ?? false) === under && (isBlank || isEmpty || (last.ink === ink && (last.bold ?? false) === bold))) last.text += ch
        else { last = { text: ch }; row.push(last); isEmpty = true }
        if (!isBlank && isEmpty) { isEmpty = false; if (ink) last.ink = ink; if (bold) last.bold = true; if (under) last.under = true }
      }
      out.push(row)
    }
    return out
  }
}

export type Cloud = { base: Canvas; stars: Point[]; room: { cx: number; cy: number; x: number; y: number; depth: number }[]; middle: Point; area: number; scale: number }

/** The resting brain for one size: outline, folds, faint neurons and the threads between near ones. */
export function cloud(cols: number, rows: number): Cloud {
  const scale = Math.min((cols * 2 - 2) / 97, (rows * 4 - 1) / 83)
  const ox = (cols * 2 - 100 * scale) / 2, oy = -scale, gap = 7 + scale * 3
  const base = new Canvas(cols, rows)
  const cerebrum = smooth(CEREBRUM, true, scale, ox, oy), cerebellum = smooth(CEREBELLUM, false, scale, ox, oy), stem = smooth(STEM, false, scale, ox, oy)
  const stars: Point[] = [], rnd = seeded(11)
  const isFree = (p: Point, d: number) => stars.every(s => (s.x - p.x) ** 2 + (s.y - p.y) ** 2 >= d * d)
  const trace = (line: Point[], ink: string, rank: number) => { for (const p of line) { base.dot(p.x, p.y, ink, rank); if (isFree(p, gap)) stars.push(p) } }
  for (const line of [cerebrum, cerebellum, stem]) trace(line, 'promptBorder', 3)
  for (const f of FOLDS) trace(smooth(f, false, scale, ox, oy), 'subtle', 2)
  for (let i = 0; i < 1500; i++) {
    const p = { x: rnd() * cols * 2, y: rnd() * rows * 4 }
    if (isFree(p, gap) && (isInside(cerebrum, p.x, p.y) || isInside(cerebellum, p.x, p.y))) stars.push(p)
  }
  // Two neurons are linked when no third one stands between them: a net without crossings.
  for (let i = 0; i < stars.length; i++) for (let j = i + 1; j < stars.length; j++) {
    const a = stars[i]!, b = stars[j]!, d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2, x = (a.x + b.x) / 2, y = (a.y + b.y) / 2
    if (d < (gap * 2.2) ** 2 && stars.every((s, k) => k === i || k === j || (s.x - x) ** 2 + (s.y - y) ** 2 >= d / 4)) base.line(a, b, 'subtle', 1)
  }
  for (const s of stars) base.dot(s.x, s.y, 'inactive', 4)
  const room: Cloud['room'] = [], rim = [...cerebrum, ...cerebellum].filter((_, i) => i % 3 === 0)
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    const x = cx * 2 + 0.5, y = cy * 4 + 1.5
    if (!isInside(cerebrum, x, y) && !isInside(cerebellum, x, y)) continue
    let near = Infinity
    for (const p of rim) near = Math.min(near, (p.x - x) ** 2 + (p.y - y) ** 2)
    room.push({ cx, cy, x, y, depth: Math.sqrt(near) })
  }
  return { base, stars, room, middle: { x: ox + 51 * scale, y: oy + 31 * scale }, area: room.length * 8, scale }
}

/** Where a neuron sits: its core is `w` cells from `cx`, a disc of `r` dots around it (0: only the number). */
export type Spot = { id: string; x: number; y: number; r: number; cx: number; cy: number; w: number; name?: { cx: number; cy: number; text: string } }
export type Plan = { size: string; spots: Map<string, Spot>; paths: Map<string, Point[]> }

const MARK = { run: '', done: '✓', fail: '✗' }
/** Claude is light alone, without a sign. */
export const core = (a: Neuron) => (a.parent === undefined ? '' : `${a.n}${MARK[a.state]}`)
/** A fixed number from 0 to 1 for each dot: light that thins out keeps its grain and does not flicker. */
export const grain = (x: number, y: number) => (Math.imul(Math.imul(x, 73856093) ^ Math.imul(y, 19349663), 2654435761) >>> 8) / 16777216

/** Room for this many agents; the picture only rearranges when a step is passed. */
const STEPS = [4, 9, 20, 60]

const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const wide = (a: Point, b: Point) => Math.hypot((a.x - b.x) / WIDE, a.y - b.y)

/** How near a point comes to the straight line from a to b. */
function off(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t)
}

/** A slightly bent line from rim to rim, a step to a dot, bent to the side where it meets fewer others. */
function bow(a: Spot, b: Spot, others: readonly Spot[]): Point[] {
  const dx = b.x - a.x, dy = b.y - a.y, n = Math.ceil(Math.hypot(dx, dy) * 1.04)
  const [left, right] = [-0.16, 0.16].map(bend => {
    const path: Point[] = [], mx = (a.x + b.x) / 2 - dy * bend, my = (a.y + b.y) / 2 + dx * bend
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t, p = { x: u * u * a.x + 2 * u * t * mx + t * t * b.x, y: u * u * a.y + 2 * u * t * my + t * t * b.y }
      if (near(p, a) > Math.max(a.r + 1.5, 3) && near(p, b) > Math.max(b.r + 1.5, 3)) path.push(p)
    }
    return { path, hits: others.filter(o => o !== a && o !== b && path.some(p => near(p, o) < o.r + 2)).length }
  })
  return right!.hits < left!.hits ? right!.path : left!.path
}

/** Gives every agent a place: around main, or near the agent that started it. Those of `old` stay where they are. */
export function place(agents: readonly Neuron[], c: Cloud, longest: number, old?: Plan): Plan {
  const step = STEPS.find(s => agents.length - 1 <= s) ?? 60, size = `${c.base.cols}x${c.base.rows}/${step}`
  const gap = 0.92 * Math.sqrt(c.area / WIDE / (step + 1)), r = gap * 0.36 < 3 ? 0 : Math.min(gap * 0.36, 4.7 + c.scale)
  const spots = new Map<string, Spot>(), all: Spot[] = []
  // A drawing that takes a second is thrown out, so the more agents there are, the fewer places are tried for each.
  const stride = Math.ceil(c.room.length / Math.max(100, 500_000 / agents.length ** 2)), room = c.room.filter((_, i) => i % stride === 0)
  for (const a of agents) {
    let at: Point | undefined = old?.size === size ? old.spots.get(a.id) : undefined
    const parent = spots.get(a.parent ?? '') ?? all[0]
    if (parent === undefined) at ??= c.middle
    else for (let need = gap; at === undefined; need *= 0.88) {
      const reach = gap * (parent === all[0] ? 1.35 : 1.05), kin = agents.filter(b => b.parent === a.parent && spots.has(b.id)).map(b => spots.get(b.id)!)
      let best = -Infinity
      for (const s of room) {
        if (s.depth < Math.min(r + 1.5, need / 2)) continue
        let free = Infinity, hits = 0
        for (const o of all) { free = Math.min(free, wide(o, s)); if (o !== parent && off(o, parent, s) < o.r + 2) hits++ }
        if (free < need) continue
        const angle = Math.atan2(s.y - parent.y, s.x - parent.x)
        const turn = Math.min(1.6, ...kin.map(k => Math.abs(((Math.atan2(k.y - parent.y, k.x - parent.x) - angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI)))
        const score = turn - Math.abs(wide(parent, s) - reach) / gap - hits * 0.8 + Math.min(free / need, 1.6) * 0.5
        if (score > best) { best = score; at = s }
      }
      if (need < 1) at ??= parent
    }
    const w = [...core(a)].length, cx = Math.round((at!.x - w + 0.5) / 2), cy = Math.round((at!.y - 1.5) / 4)
    const spot = { id: a.id, x: cx * 2 + w - 0.5, y: cy * 4 + 1.5, r: parent === undefined ? Math.max(r * 1.2, 4) : r, cx, cy, w }
    spots.set(a.id, spot); all.push(spot)
  }
  const paths = new Map<string, Point[]>()
  for (const a of agents) if (a.parent !== undefined) paths.set(a.id, bow(spots.get(a.parent) ?? all[0]!, spots.get(a.id)!, all))

  // Names go where they cover nobody, and of those places where they cover the least of a line.
  const { cols, rows } = c.base, taken = new Uint8Array(cols * rows), lines = new Uint8Array(cols * rows)
  const box = (x0: number, x1: number, y0: number, y1: number, fn: (i: number) => void) => { for (let y = Math.max(0, y0); y <= Math.min(rows - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(cols - 1, x1); x++) fn(y * cols + x) }
  for (const s of all) box(Math.min(s.cx, Math.floor((s.x - s.r) / 2)), Math.max(s.cx + s.w - 1, Math.floor((s.x + s.r) / 2)), Math.floor((s.y - s.r) / 4), Math.floor((s.y + s.r) / 4), i => { taken[i] = 1 })
  for (const p of paths.values()) for (const q of p) { const i = (Math.round(q.y) >> 2) * cols + (Math.round(q.x) >> 1); if (lines[i] !== undefined) lines[i] = 1 }
  if (longest > 0) for (const a of agents) {
    const s = spots.get(a.id)!, side = Math.ceil((s.r + 1) / 2), under = Math.max(1, Math.round((s.r + 2) / 4))
    for (const max of [longest, 12, 8]) {
      const text = cut(a.name, Math.min(max, longest)), n = cells(text), mid = Math.round((s.x - n) / 2)
      let best = Infinity
      for (const [cx, cy] of [[s.cx + s.w + side, s.cy], [s.cx - side - n, s.cy], [mid, s.cy + under], [mid, s.cy - under]] as const) {
        if (cx < 0 || cx + n > cols || cy < 0 || cy >= rows) continue
        let cost = 0
        box(cx - 1, cx + n, cy, cy, i => { cost += taken[i] ? 1000 : lines[i]! })
        if (cost < Math.min(best, 1000)) { best = cost; s.name = { cx, cy, text } }
      }
      if (s.name !== undefined) { box(s.name.cx - 1, s.name.cx + n, s.name.cy, s.name.cy, i => { taken[i] = 1 }); break }
    }
  }
  return { size, spots, paths }
}

/** What moves: how far an agent's signals have run, how long ago it ended, and how long it still glows. */
export type Life = { at: number; ended: number; glow: number; state: Neuron['state'] }

const BURST = 3, SPREAD = 9
const every = (path: readonly Point[], scale: number) => Math.min(path.length + 14, 60 * scale)

/** Moves every signal one frame on; says whether anything is moving. */
export function move(agents: readonly Neuron[], plan: Plan, lives: Map<string, Life>, scale: number): boolean {
  let isMoving = false
  for (const a of agents) {
    const path = plan.paths.get(a.id), life = lives.get(a.id) ?? { at: 0, ended: -1, glow: 0, state: a.state }
    lives.set(a.id, life)
    life.glow = Math.max(0, life.glow - 1)
    if (life.state === 'run' && a.state !== 'run') life.ended = 0
    life.state = a.state
    if (a.state === 'run') {
      life.ended = -1
      isMoving = true
      if (path === undefined) { life.at++; continue }
      const gap = every(path, scale), before = Math.floor((life.at - path.length) / gap)
      life.at += (a.isTool ? 3.2 : 1.6) * scale
      if (Math.floor((life.at - path.length) / gap) > before) life.glow = 4
    } else if (life.ended >= 0 && path !== undefined) {
      isMoving = true
      life.ended += 4 * scale
      const parent = lives.get(a.parent!)
      if (life.ended > path.length && parent) parent.glow = 3
      if (life.ended > path.length + BURST * SPREAD) life.ended = -1
    }
  }
  return isMoving
}

/** One frame. `frame` counts tenths of a second. */
export function paint(c: Cloud, plan: Plan, agents: readonly Neuron[], lives: ReadonlyMap<string, Life>, frame: number, chosen: string | null, hover: string | null, isMini = false): Canvas {
  const out = c.base.copy()
  const heat = new Map<number, string>()
  const comet = (path: readonly Point[], head: number, turn: 1 | -1, hot: string, warm: string) => {
    for (let k = 0; k < 7 + c.scale * 2; k++) {
      const p = path[Math.round(head - k * turn)]
      if (p === undefined) continue
      const ink = k < 2 ? hot : warm
      out.dot(p.x, p.y, ink, k < 2 ? 51 : 50)
      if (k < 4) { out.dot(p.x + 1, p.y, ink, k < 2 ? 51 : 50); out.dot(p.x, p.y + 1, ink, k < 2 ? 51 : 50) }
      if (k === 0) c.stars.forEach((s, i) => { if (near(s, p) < 6 + c.scale * 3) heat.set(i, warm) })
    }
  }
  for (const a of agents) {
    const path = plan.paths.get(a.id), life = lives.get(a.id)
    if (path === undefined || life === undefined) continue
    const isBack = life.ended >= 0, isOn = a.state === 'run' || isBack, ink = a.state === 'fail' ? 'error' : 'claude'
    for (const p of path) out.dot(p.x, p.y, isOn ? ink : 'promptBorder', isOn ? 30 : 20)
    if (a.state === 'run') for (let p = life.at % every(path, c.scale); p < path.length + 12; p += every(path, c.scale)) comet(path, p, 1, 'text', 'claudeShimmer')
    if (isBack) for (let k = 0; k < BURST; k++) comet(path, path.length - 1 - life.ended + k * SPREAD, -1, 'text', ink === 'error' ? 'error' : 'claudeShimmer')
  }
  const main = agents[0], heart = main && plan.spots.get(main.id)
  c.stars.forEach((s, i) => {
    // While Claude thinks, a wave runs out from it through the whole brain.
    if (main?.state === 'run' && heart) { const wave = (near(heart, s) - frame * 1.6 * c.scale) % (46 * c.scale); if (wave > -4 * c.scale) heat.set(i, 'claude') }
    const glint = Math.sin(frame * 0.09 + i * 2.4)
    const ink = heat.get(i) ?? (glint > 0.96 ? 'text' : glint > 0.86 ? 'inactiveShimmer' : undefined)
    if (ink === undefined) return
    out.dot(s.x, s.y, ink, 9)
    if (heat.has(i)) { out.dot(s.x + 1, s.y, ink, 9); out.dot(s.x, s.y + 1, ink, 9); out.dot(s.x + 1, s.y + 1, ink, 9) }
  })
  for (const a of agents) {
    const s = plan.spots.get(a.id), life = lives.get(a.id)
    if (s === undefined) continue
    const isMain = a.parent === undefined, isRun = a.state === 'run', isHot = (life?.glow ?? 0) > 0, beat = Math.sin(frame * 0.38 + a.n)
    const ink = isRun ? (isHot || beat > 0.75 ? 'claudeShimmer' : 'claude') : a.state === 'fail' ? 'error' : isMain ? 'claude' : isHot ? 'claudeShimmer' : 'inactive'
    const isPicked = a.id === chosen || a.id === hover, r = s.r === 0 ? 0 : s.r + (isRun ? beat * 0.6 + (isHot ? 0.8 : 0) : 0), edge = r + (isPicked ? 2.2 : 0)
    if (isMain) {
      const wide = r * 1.7
      for (let y = Math.floor(s.y - wide); y <= s.y + wide; y++) for (let x = Math.floor(s.x - wide); x <= s.x + wide; x++) {
        const d = Math.hypot(x - s.x, y - s.y) / wide
        if (grain(x, y) < 1.5 - d * 1.6) out.dot(x, y, d < 0.45 ? 'text' : d < 0.75 ? 'claude' : 'claudeShimmer', d < 0.45 ? 63 : d < 0.75 ? 62 : 61)
      }
    } else if (s.r > 0) for (let y = Math.floor(s.y - edge); y <= s.y + edge; y++) for (let x = Math.floor(s.x - edge); x <= s.x + edge; x++) {
      const d = Math.hypot(x - s.x, y - s.y)
      if (d <= r && (isRun || d > r - 1.1)) out.dot(x, y, ink, 61)
      else if (d <= r) out.dot(-1, -1, '', 0)
      else if (isPicked && d > edge - 1 && d <= edge) out.dot(x, y, 'text', 60)
    }
    if (isMini && agents.length > 13) { if (!isMain) for (let i = 0; i < 4; i++) out.dot(s.x + (i & 1), s.y + (i >> 1), ink, 61); continue }
    const label = core(a)
    out.text(s.cx, s.cy, label, a.state === 'fail' ? 'error' : 'text', true)
    if (a.state === 'done') out.text(s.cx + s.w - 1, s.cy, isMain ? '' : '✓', 'success', true)
    if (s.name) {
      const { cx, cy, text } = s.name
      out.text(cx - 1, cy, ` ${text} `, isRun || isPicked ? 'text' : 'inactive')
      if (isPicked) out.text(cx, cy, text, 'text', true, true)
    }
  }
  return out
}
