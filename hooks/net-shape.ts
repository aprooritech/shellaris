// The glowing network without a clock: a turning sphere or a spiral galaxy of points and threads, with the agents on orbits around Claude.
// Every number here is chosen for a machine without a JIT: flat arrays, no objects per dot, one light level per cell.
import { core, grain } from './brain-shape'
import type { Neuron, Run } from './brain-shape'
import { cells, cut } from './ui'

export type Colours = { line: string; accent: string; accent2: string; glow: string; text: string; dim: string }

/** Light levels of the ramp; 0 is dark, the one after the last is a failure. */
const LEVELS = 24, FAILED = LEVELS + 1
const DOT = [1, 8, 2, 16, 4, 32, 64, 128]
const BRAILLE = Array.from({ length: 256 }, (_, i) => (i === 0 ? ' ' : String.fromCharCode(0x2800 + i)))

/** From colour `a` to colour `b`, both six-digit hex. */
export function mix(a: string, b: string, t: number): string {
  const from = parseInt(a.slice(1), 16), to = parseInt(b.slice(1), 16)
  const part = (shift: number) => Math.round(((from >> shift) & 255) + (((to >> shift) & 255) - ((from >> shift) & 255)) * t)
  return `#${((1 << 24) | (part(16) << 16) | (part(8) << 8) | part(0)).toString(16).slice(1)}`
}

/** Dark to bright: line, the second accent half lit, the accent, the glow. */
export function ramp(c: Colours): string[] {
  const stops: [number, string][] = [[0, mix('#000000', c.line, 0.85)], [0.4, mix(c.line, c.accent2, 0.42)], [0.72, c.accent], [1, c.glow]], out = ['']
  for (let i = 0; i < LEVELS; i++) {
    const t = i / (LEVELS - 1), k = Math.max(1, stops.findIndex(s => s[0] >= t)), a = stops[k - 1]!, b = stops[k]!
    out.push(mix(a[1], b[1], (t - a[0]) / (b[0] - a[0])))
  }
  return [...out, 'error']
}

type Glyph = { ch: string; ink: string; bold?: boolean; under?: boolean }

/** Braille cells with one light level each; the brightest dot of a cell gives it its colour. */
export class Grid {
  readonly bits: Uint8Array; readonly level: Uint8Array; readonly mark: Uint16Array
  glyphs: Glyph[] = []
  constructor(readonly cols: number, readonly rows: number) {
    this.bits = new Uint8Array(cols * rows); this.level = new Uint8Array(cols * rows); this.mark = new Uint16Array(cols * rows)
  }
  clear() { this.bits.fill(0); this.level.fill(0); this.mark.fill(0); this.glyphs = [] }
  dot(x: number, y: number, level: number) {
    const X = Math.round(x), Y = Math.round(y)
    if (X < 0 || Y < 0 || X >= this.cols * 2 || Y >= this.rows * 4) return
    const i = (Y >> 2) * this.cols + (X >> 1)
    this.bits[i]! |= DOT[(Y & 3) * 2 + (X & 1)]!
    if (level > this.level[i]!) this.level[i] = level
  }
  /** `gap` 2 leaves every other dot out: a thread far away. */
  line(x0: number, y0: number, x1: number, y1: number, level: number, gap = 1) {
    const { bits, level: levels, cols } = this, w = cols * 2 - 1, h = this.rows * 4 - 1
    x0 = Math.max(0, Math.min(w, x0)); x1 = Math.max(0, Math.min(w, x1)); y0 = Math.max(0, Math.min(h, y0)); y1 = Math.max(0, Math.min(h, y1))
    const dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / gap) || 1, ix = dx / n, iy = dy / n
    x0 += 0.5; y0 += 0.5
    for (let k = 0; k <= n; k++) {
      const X = x0 | 0, Y = y0 | 0, i = (Y >> 2) * cols + (X >> 1)
      bits[i]! |= DOT[(Y & 3) * 2 + (X & 1)]!
      if (level > levels[i]!) levels[i] = level
      x0 += ix; y0 += iy
    }
  }
  /** Light falls on what is already there: threads near a glowing thing shine, the empty space stays dark. */
  light(x: number, y: number, r: number, level: number) {
    const { bits, level: levels, cols } = this, x1 = Math.min(cols - 1, (x + r) >> 1), y1 = Math.min(this.rows - 1, (y + r) >> 2)
    for (let cy = Math.max(0, (y - r) >> 2); cy <= y1; cy++) for (let cx = Math.max(0, (x - r) >> 1); cx <= x1; cx++) {
      const i = cy * cols + cx
      if (bits[i] === 0) continue
      const dx = cx * 2 + 0.5 - x, dy = cy * 4 + 1.5 - y, l = level * (1 - Math.sqrt(dx * dx + dy * dy) / r)
      if (l > levels[i]!) levels[i] = l
    }
  }
  /** A ball lit from the upper left, or with `isRing` its outline; both keep a dark rim so that nothing touches them. */
  ball(x: number, y: number, r: number, level: number, isRing: boolean) {
    const { bits, level: levels, cols } = this, w = cols * 2, h = this.rows * 4, out = r + 1.7
    for (let Y = Math.max(0, Math.ceil(y - out)); Y < h && Y <= y + out; Y++) for (let X = Math.max(0, Math.ceil(x - out)); X < w && X <= x + out; X++) {
      const dx = X - x, dy = Y - y, d = Math.sqrt(dx * dx + dy * dy)
      if (d > out) continue
      const i = (Y >> 2) * cols + (X >> 1), bit = DOT[(Y & 3) * 2 + (X & 1)]!
      if (d > r || (isRing && d < r - 1.1)) { bits[i]! &= ~bit; continue }
      bits[i]! |= bit
      const l = isRing ? level : Math.min(LEVELS, level - (7 * Math.hypot(dx + r * 0.35, dy + r * 0.35)) / r)
      if (l > levels[i]!) levels[i] = l
    }
  }
  /** Light without an edge: dense and bright in the middle, thinning out to nothing at `r`. */
  core(x: number, y: number, r: number, level: number) {
    for (let Y = Math.ceil(y - r); Y <= y + r; Y++) for (let X = Math.ceil(x - r); X <= x + r; X++) {
      const d = Math.hypot(X - x, Y - y) / r
      if (d < 1 && grain(X, Y) < 1.5 - d * 1.6) this.dot(X, Y, level * (1.1 - 0.85 * d))
    }
  }
  text(cx: number, cy: number, text: string, look: Omit<Glyph, 'ch'>) {
    for (const ch of text) {
      const wide = cells(ch)
      // The second cell of a wide sign holds nothing of its own.
      if (cx >= 0 && cx + wide <= this.cols && cy >= 0 && cy < this.rows) for (let k = 0; k < wide; k++) this.mark[cy * this.cols + cx + k] = this.glyphs.push({ ch: k === 0 ? ch : '', ...look })
      cx += wide
    }
  }
  /** Each row as few runs as it can be: a blank and a nearly equal light join the run before them. */
  runs(inks: readonly string[], near = 2): Run[][] {
    const { cols, bits, level, mark } = this, out: Run[][] = []
    for (let y = 0; y < this.rows; y++) {
      const row: Run[] = []
      let words = '', light = 0, blanks = ''
      const flush = () => { if (words !== '') row.push(light === 0 ? { text: words } : { text: words, ink: inks[light]! }); words = ''; light = 0 }
      for (let i = y * cols, end = i + cols; i < end; i++) {
        const m = mark[i]!, b = bits[i]!
        if (m !== 0) {
          words += blanks; blanks = ''; flush()
          const { ch, ...look } = this.glyphs[m - 1]!, last = row[row.length - 1]
          if (last !== undefined && last.ink === look.ink && last.under === look.under && last.bold === look.bold) last.text += ch
          else row.push({ text: ch, ...look })
        } else if (b === 0) blanks += ' '
        else {
          const l = level[i]!, gap = l - light
          if (light !== 0 && (gap > near || gap < -near || (l === FAILED) !== (light === FAILED))) flush()
          if (light === 0) light = l
          words += blanks + BRAILLE[b]!; blanks = ''
        }
      }
      flush()
      out.push(row)
    }
    return out
  }
}

/** The same numbers every time, so the network keeps its face. */
export function dice(seed: number) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647 }

export type Net = {
  style: 'kugel' | 'galaxie'; grid: Grid
  /** Radius and middle in dots. */
  r: number; mx: number; my: number
  /** The points at rest, in a ball of radius 1; `size` is how bright each is by itself. */
  n: number; x: Float32Array; y: Float32Array; z: Float32Array; size: Float32Array
  from: Uint16Array; to: Uint16Array; next: number[][]
  /** Where each point is in this frame. */
  sx: Float32Array; sy: Float32Array; sz: Float32Array
  /** Faint stars around it, as dots that never move. */
  specks: number[]
  /** The small one in a corner: fewer points, no names. */
  isMini: boolean
}

/** Points, and threads between near ones, for one size. Takes a while, once. */
export function net(style: Net['style'], cols: number, rows: number, isMini = false): Net {
  const isBall = style === 'kugel', rnd = dice(isBall ? 77 : 4711)
  const r = isBall ? Math.min((cols - 1) / 1.24, (rows * 2 - 1) / 1.06) : Math.min(cols - 3, (rows * 2 - 2) / 0.72)
  const n = Math.round((isBall ? Math.min(520, 60 + r * 4.4) : Math.min(2600, 200 + r * 20)) * (isMini ? 0.45 : 1))
  const x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n), size = new Float32Array(n)
  const step = Math.sqrt((4 * Math.PI) / n)
  for (let i = 0; i < n; i++) {
    if (isBall) {
      const h = Math.max(-1, Math.min(1, 1 - (2 * i + 1) / n + (rnd() - 0.5) * step * 0.7)), a = i * 2.399963 + (rnd() - 0.5) * step, w = Math.sqrt(1 - h * h)
      x[i] = Math.cos(a) * w; y[i] = h; z[i] = Math.sin(a) * w; size[i] = rnd()
    } else {
      // A fifth of the stars make the bulge, the others two arms, one in eleven strays between them.
      const isBulge = i % 6 === 0, isStray = i % 11 === 0, d = isBulge ? 0.04 + 0.26 * rnd() ** 1.4 : 0.16 + 0.84 * rnd() ** 0.85, loose = (rnd() + rnd() + rnd() - 1.5) * (isStray ? 2 : 0.42)
      const a = isBulge ? rnd() * 6.283 : (i % 2) * Math.PI + 2.1 * Math.log(d / 0.12) + loose
      x[i] = Math.cos(a) * d; z[i] = Math.sin(a) * d; y[i] = (rnd() - 0.5) * (isBulge ? 0.22 : 0.07); size[i] = (isStray ? 0.3 : 1.12 - 0.72 * d) * (0.3 + 0.7 * rnd() ** 2)
    }
  }
  const next: number[][] = Array.from({ length: n }, () => []), from: number[] = [], to: number[] = [], reach = isBall ? (step * 1.55) ** 2 : 9 / n
  // Points in squares as wide as a thread may be, so each looks only at those around it: all against all took over a second in the full window, and then the engine stops the picture.
  const wide = Math.sqrt(reach), square = (v: number) => Math.floor((v + 2) / wide), squares = new Map<number, number[]>()
  for (let i = 0; i < n; i++) { const key = square(x[i]!) * 1000 + square(z[i]!), there = squares.get(key); if (there) there.push(i); else squares.set(key, [i]) }
  for (let i = 0; i < n; i++) {
    const near: [number, number][] = [], key = square(x[i]!) * 1000 + square(z[i]!)
    for (let a = -1000; a <= 1000; a += 1000) for (let b = -1; b <= 1; b++) for (const j of squares.get(key + a + b) ?? []) {
      const d = (x[i]! - x[j]!) ** 2 + (y[i]! - y[j]!) ** 2 + (z[i]! - z[j]!) ** 2
      if (d < reach && j !== i) near.push([d, j])
    }
    for (const [, j] of near.sort((a, b) => a[0] - b[0]).slice(0, isBall ? 3 : 2)) if (!next[i]!.includes(j)) { next[i]!.push(j); next[j]!.push(i); from.push(i); to.push(j) }
  }
  const specks: number[] = [], mx = (cols >> 1) * 2 + 0.5, my = (rows >> 1) * 4 + 1.5
  for (let i = 0; i < (cols * rows) / 26; i++) {
    const a = rnd() * cols * 2, b = rnd() * rows * 4
    if (Math.hypot(a - mx, (b - my) * (isBall ? 1 : 1.5)) > r * 1.08) specks.push(a, b)
  }
  return {
    style, isMini, grid: new Grid(cols, rows), r, mx, my, n, x, y, z, size, next, specks,
    from: Uint16Array.from(from), to: Uint16Array.from(to), sx: new Float32Array(n), sy: new Float32Array(n), sz: new Float32Array(n),
  }
}

/** An agent on its orbit. `flare` is the light of what just happened, `back` the way its result still has to go, `shown` how far its name has faded in. */
export type Body = { lon: number; y: number; rad: number; state: Neuron['state']; isTool: boolean; flare: number; back: number; side: 1 | -1; shown: number; near: number[] }
type Spark = { at: number; to: number; t: number; hops: number }
type Wave = { x: number; y: number; z: number; r: number }
export type Spot = { id: string; x: number; y: number; r: number }
export type Live = { turn: number; time: number; energy: number; heat: Float32Array; bodies: Map<string, Body>; sparks: Spark[]; waves: Wave[]; spots: Spot[] }

export const live = (n: Net): Live => ({ turn: 0.4, time: 0, energy: 0, heat: new Float32Array(n.n), bodies: new Map(), sparks: [], waves: [], spots: [] })

type Home = { lon: number; y: number; rad: number }

/** Where each agent belongs. On the sphere everyone has a height of its own, so names run in rows of their own; a child keeps near its parent. */
export function homes(style: Net['style'], agents: readonly Neuron[]): Map<string, Home> {
  const out = new Map<string, Home>(), m = agents.length - 1
  let k = 0
  for (const a of agents) {
    if (a.parent === undefined) { out.set(a.id, { lon: 0, y: 0, rad: 0 }); continue }
    const up = out.get(a.parent), isChild = up !== undefined && up.rad > 0, kin = agents.filter(b => b.parent === a.parent).indexOf(a)
    if (style === 'kugel') {
      // The rows in the middle belong to Claude.
      const t = ((k + 0.5) / m) * 2 - 1, y = (t <= 0 ? -1 : 1) * (0.24 + 0.6 * Math.abs(t))
      out.set(a.id, { lon: isChild ? up.lon + 1 * (kin % 2 ? -1 : 1) : 1 + k * 2.399963, y, rad: 1.12 * Math.sqrt(1 - 0.85 * y * y) })
    } else out.set(a.id, isChild ? { lon: up.lon + 0.42 * (kin + 1), y: 0, rad: up.rad > 0.7 ? up.rad - 0.13 : up.rad + 0.13 } : { lon: 1 + k * 2.399963, y: 0, rad: 0.42 + 0.56 * (((k + 1) * 0.618034) % 1) })
    k++
  }
  return out
}

/** Everything moves on by `dt` ticks; `isStill` puts it where it belongs at once. */
export function step(n: Net, v: Live, agents: readonly Neuron[], dt: number, isStill = false) {
  const { heat } = v, busy = agents.filter(a => a.state === 'run').length, want = Math.min(1, busy / 6), rest = 0.86 ** dt
  v.energy = isStill ? want : v.energy + (want - v.energy) * 0.05 * dt
  if (!isStill) { v.turn += (0.011 + 0.022 * v.energy) * dt; v.time += dt }
  for (let i = 0; i < n.n; i++) heat[i]! *= rest

  const home = homes(n.style, agents), ease = isStill ? 1 : 1 - 0.88 ** dt
  for (const id of v.bodies.keys()) if (!home.has(id)) v.bodies.delete(id)
  const spark = (b: Body) => { const at = b.near[Math.floor(Math.random() * b.near.length)], to = at === undefined ? undefined : n.next[at]![Math.floor(Math.random() * n.next[at]!.length)]; if (at !== undefined && to !== undefined && v.sparks.length < 36) v.sparks.push({ at, to, t: 0, hops: 4 }) }
  for (const a of agents) {
    const h = home.get(a.id)!, up = v.bodies.get(a.parent ?? '')
    let b = v.bodies.get(a.id)
    // A new one is born where its parent is and flies to its orbit.
    if (b === undefined) v.bodies.set(a.id, b = { lon: up?.rad ? up.lon : h.lon - 1.2, y: up?.y ?? 0, rad: up?.rad ?? 0, state: a.state, isTool: false, flare: a.state === 'run' ? 1 : 0, back: 0, side: 1, shown: 0, near: [] })
    b.lon += (h.lon - b.lon) * ease; b.y += (h.y - b.y) * ease; b.rad += (h.rad - b.rad) * ease
    b.flare = isStill ? 0 : b.flare * 0.88 ** dt; b.back = isStill ? 0 : Math.max(0, b.back - 0.045 * dt); b.shown = isStill ? 1 : Math.min(1, b.shown + 0.16 * dt)
    if (isStill) { b.state = a.state; b.isTool = a.isTool; continue }
    if (a.isTool && !b.isTool) { b.flare = 1; for (let k = 0; k < 6; k++) spark(b) }
    if (a.isTool && Math.random() < 0.16 * dt) spark(b)
    if (b.state === 'run' && a.state !== 'run') {
      b.flare = 1; b.back = 1
      const at = b.near[0]
      if (at !== undefined) v.waves.push({ x: n.x[at]!, y: n.y[at]!, z: n.z[at]!, r: 0 })
    }
    b.state = a.state; b.isTool = a.isTool
  }
  if (isStill) { v.sparks = []; v.waves = []; heat.fill(0); return }

  v.sparks = v.sparks.filter(s => {
    s.t += 0.3 * dt
    if (s.t < 1) return true
    heat[s.to] = 1; s.at = s.to; s.t = 0; s.hops--
    s.to = n.next[s.at]![Math.floor(Math.random() * n.next[s.at]!.length)]!
    return s.hops > 0
  })
  v.waves = v.waves.filter(w => {
    w.r += 0.075 * dt
    const light = 1.15 - w.r * 0.38
    for (let i = 0; i < n.n; i++) { const d = Math.hypot(n.x[i]! - w.x, n.y[i]! - w.y, n.z[i]! - w.z) - w.r; if (d < 0.02 && d > -0.13) heat[i] = Math.max(heat[i]!, light) }
    return w.r < 2.1
  })
  // Single points light up by themselves: it lives, also when nobody works.
  if (Math.random() < (0.12 + 0.6 * v.energy) * dt) heat[Math.floor(Math.random() * n.n)] = 0.8
}

/** The turn around the upright axis, then a lean to the side and one towards the viewer, as nine numbers. */
function view(turn: number, lean: number, tilt: number) {
  const c = Math.cos(turn), s = Math.sin(turn), cl = Math.cos(lean), sl = Math.sin(lean), ct = Math.cos(tilt), st = Math.sin(tilt)
  return [c * cl, -sl, s * cl, c * sl * ct + s * st, cl * ct, s * sl * ct - c * st, c * sl * st - s * ct, cl * st, s * sl * st + c * ct] as const
}
const EYE = 4.2

/** One frame. Keeps where the agents are in `v.spots`, for the pointer. */
export function draw(n: Net, v: Live, agents: readonly Neuron[], c: Colours, chosen: string | null, hover: string | null): Run[][] {
  const { grid: g, r, mx, my, sx, sy, sz, size } = n, { heat, energy } = v, isBall = n.style === 'kugel', nod = Math.sin(v.time * 0.011) * 0.06
  g.clear()
  for (let i = 0; i < n.specks.length; i += 2) g.dot(n.specks[i]!, n.specks[i + 1]!, i % 3 === 0 ? 5 : 2)

  const [a, b, d, e, f, h, k, l, m] = isBall ? view(v.turn, 0.3, 0.36 + nod) : view(v.turn, 0.2, 0.78 + nod)
  for (let i = 0; i < n.n; i++) {
    const x = n.x[i]!, y = n.y[i]!, z = n.z[i]!, deep = k * x + l * y + m * z, big = (r * EYE) / (EYE - deep)
    sx[i] = mx + (a * x + b * y + d * z) * big; sy[i] = my + (e * x + f * y + h * z) * big; sz[i] = deep
  }
  const base = 2.2 + energy * 1.6
  for (let i = 0; i < n.from.length; i++) {
    const p = n.from[i]!, q = n.to[i]!, warm = heat[p]! + heat[q]!, deep = (sz[p]! + sz[q]! + 2) / 4
    if (isBall) g.line(sx[p]!, sy[p]!, sx[q]!, sy[q]!, Math.min(LEVELS, base + deep * deep * deep * 7 + warm * 11), warm > 0.2 || deep > 0.6 ? 1 : deep > 0.35 ? 2 : 4)
    else if (warm > 0.15) g.line(sx[p]!, sy[p]!, sx[q]!, sy[q]!, Math.min(LEVELS, 6 + warm * 9))
  }
  for (let i = 0; i < n.n; i++) {
    const deep = (sz[i]! + 1) / 2, warm = heat[i]!, x = sx[i]!, y = sy[i]!
    const light = Math.min(LEVELS, isBall ? base + 1 + deep * deep * (7 + size[i]! * 8) + warm * 12 : 2.5 + size[i]! * 13 + energy * 2 + warm * 12)
    g.dot(x, y, light)
    if (warm > 0.3 || (isBall ? deep > 0.62 : size[i]! > 0.7)) { g.dot(x + 1, y, light); g.dot(x, y + 1, light); g.dot(x + 1, y + 1, light) }
  }
  for (const s of v.sparks) {
    const x = sx[s.at]! + (sx[s.to]! - sx[s.at]!) * s.t, y = sy[s.at]! + (sy[s.to]! - sy[s.at]!) * s.t
    g.line(sx[s.at]!, sy[s.at]!, x, y, 19)
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) g.dot(x + dx, y + dy, LEVELS)
  }

  // Claude in the middle, the agents around it, those behind first.
  const o = isBall ? view(v.turn, 0, 0.15) : view(v.turn, 0.2, 0.78 + nod)
  const spot = (lon: number, y: number, rad: number) => {
    const x = Math.cos(lon) * rad, z = Math.sin(lon) * rad, deep = o[6] * x + o[7] * y + o[8] * z, big = (r * EYE) / (EYE - deep)
    return { x: mx + (o[0] * x + o[1] * y + o[2] * z) * big, y: my + (o[3] * x + o[4] * y + o[5] * z) * big, z: deep }
  }
  const { isMini } = n, many = agents.length - 1, dotR = Math.max(isMini && many <= 8 ? 3 : 1.6, Math.min(8.5, r * 0.125) * (many <= 8 ? 1 : many <= 20 ? 0.72 : 0.46) * (isBall ? 1 : 0.62))
  const main = agents[0], heart = main && v.bodies.get(main.id), isAwake = main?.state === 'run', beat = Math.sin(v.time * (isAwake ? 0.34 : 0.13)), glow = Math.max(isMini ? 3 : 4.4, r * (isBall ? 0.135 : 0.085)) * (1 + beat * (isAwake ? 0.14 : 0.07) + (heart?.flare ?? 0) * 0.15)
  const seen = agents.flatMap(a => {
    const body = v.bodies.get(a.id)
    if (body === undefined) return []
    const at = spot(body.lon, body.y, body.rad), near = (at.z + 1.1) / 2.2, isRun = a.state === 'run'
    return [{ a, body, ...at, near, size: a.parent === undefined ? glow : dotR * (0.74 + 0.4 * near) * (isRun ? 1 + Math.sin(v.time * 0.3 + a.n) * 0.06 + body.flare * 0.3 : 0.82) }]
  })
  const where = new Map(seen.map(s => [s.a.id, s]))
  v.spots = seen.map(s => ({ id: s.a.id, x: s.x, y: s.y, r: s.size }))

  // Rings of light leave Claude while it thinks.
  if (isAwake) for (let ring = 0; ring < 2; ring++) {
    const out = ((v.time * 0.018 + ring * 0.5) % 1), w = glow + out * r * 0.62, dots = Math.round(w * 2.2)
    for (let i = 0; i < dots; i++) { const t = (i / dots) * 6.2832; g.dot(mx + Math.cos(t) * w, my + Math.sin(t) * w * (isBall ? 1 : 0.7), 14 - out * 12) }
  }
  for (const s of seen) {
    const { a, body } = s, up = where.get(a.parent ?? '') ?? seen[0]!
    if (a.parent === undefined) continue
    const isRun = a.state === 'run'
    if (!isBall) {
      // The orbit, and the tail the star draws along it.
      for (let i = 0; i < 40; i++) { const p = spot((i / 40) * 6.2832, 0, body.rad); g.dot(p.x, p.y, 4) }
      const long = isRun ? 0.7 : 0.3, dots = Math.round(body.rad * r * long)
      for (let i = 1; i < dots; i++) { const t = i / dots, p = spot(body.lon + t * long, 0, body.rad); g.dot(p.x, p.y, 4 + (isRun ? 16 : 7) * (1 - t)) ; if (isRun && t < 0.4) g.dot(p.x, p.y + 1, 18 - t * 20) }
    }
    const dx = s.x - up.x, dy = s.y - up.y, long = Math.hypot(dx, dy), first = up.size + 1, last = long - s.size - 1, line = (many > 14 ? 7 : 13) + s.near * 5
    // Many beams in a small picture would fill it, so there they are threads like those of who has finished.
    if ((!isRun || (isMini && many > 8)) && body.back === 0) { if (last > first) g.line(up.x + (dx * first) / long, up.y + (dy * first) / long, up.x + (dx * last) / long, up.y + (dy * last) / long, 4 + s.near * 3, 3); continue }
    // The beam: calm light, with pulses that run out to the agent, faster while it uses a tool, and one that brings its result home.
    const isSteep = Math.abs(dy) > Math.abs(dx), gap = Math.max(26, r * 0.7), head = isRun ? v.time * (a.isTool ? 3 : 1.7) * Math.max(1, r / 50) : 0, home = body.back * long
    for (let i = first; i < last; i++) {
      const behind = isRun ? (((head - i) % gap) + gap) % gap : 99, late = body.back > 0 ? i - home : 99
      const light = Math.max(line, behind < 12 ? LEVELS - behind * 1.1 : 0, late >= 0 && late < 20 ? LEVELS - late * 0.7 : 0), x = up.x + (dx * i) / long, y = up.y + (dy * i) / long
      // As wide as light needs to be seen: two dots, four in a pulse; one among many.
      g.dot(x, y, light); if (many > 14 && light < 18) continue
      if (isSteep) g.dot(x + 1, y, light); else g.dot(x, y + 1, light)
      if (light > 19) { if (isSteep) { g.dot(x - 1, y, light); g.dot(x + 2, y, light) } else { g.dot(x, y - 1, light); g.dot(x, y + 2, light) } }
    }
    // It holds on to the points it passes; which ones, it looks up a few times a second.
    if (body.near.length === 0 || (Math.round(v.time) + a.n) % 5 === 0) {
      let one = 0, two = 0, three = 0, d1 = 9, d2 = 9, d3 = 9
      const px = (s.x - mx) / r, py = (s.y - my) / r
      for (let i = 0; i < n.n; i++) {
        const q = ((sx[i]! - mx) / r - px) ** 2 + ((sy[i]! - my) / r - py) ** 2 + (isBall ? (sz[i]! - s.z) ** 2 : 0)
        if (q < d1) { three = two; d3 = d2; two = one; d2 = d1; one = i; d1 = q } else if (q < d2) { three = two; d3 = d2; two = i; d2 = q } else if (q < d3) { three = i; d3 = q }
      }
      body.near = [one, two, three]
    }
    for (const i of body.near) g.line(s.x, s.y, sx[i]!, sy[i]!, 8 + s.near * 5 + body.flare * 9)
  }
  g.light(mx, my, r * (0.34 + energy * 0.1 + beat * 0.04), 14)
  for (const s of seen) if (s.a.parent !== undefined && (s.a.state === 'run' || s.body.flare > 0.1)) g.light(s.x, s.y, s.size * (2 + s.body.flare * 2.4), 12 + s.near * 4 + s.body.flare * 7)
  for (const s of [...seen].sort((p, q) => p.z - q.z)) {
    const isMain = s.a.parent === undefined, isRun = s.a.state === 'run', { flare } = s.body
    // A broken ring turns around whoever works; what just happened leaves as a wave.
    const ring = (w: number, level: number, arcs: number) => { const dots = Math.round(w * 6.3); for (let i = 0; i < dots; i++) { const t = (i / dots) * 6.2832; if (arcs === 0 || Math.sin(t * arcs + v.time * 0.22) > 0) g.dot(s.x + Math.cos(t) * w, s.y + Math.sin(t) * w, level) } }
    if (isRun && !isMain && s.size > 2.5) ring(s.size + 2.6, 7 + s.near * 8, 2)
    if (flare > 0.08) ring(s.size + 3 + (1 - flare) * r * 0.3, 6 + flare * 18, 0)
    if (s.a.id === chosen || s.a.id === hover) g.ball(s.x, s.y, s.size + 2.2, LEVELS, true)
    if (isMain) g.core(s.x, s.y, s.size * 1.7, isRun ? LEVELS : LEVELS - 4)
    else if (isRun) g.ball(s.x, s.y, s.size, LEVELS + 1 - (1 - s.near) * 8, false)
    else g.ball(s.x, s.y, s.size, s.a.state === 'fail' ? FAILED : 9 + s.near * 6, true)
  }

  // Numbers first, those in front before those behind; then names, where they cover no other word.
  const { cols, rows } = g
  // A crowd in a corner is a swarm of lights, too many to number.
  if (isMini && many > 12) return g.runs(ramp(c))
  const isFree = (x: number, y: number, w: number) => { if (x < 0 || x + w > cols || y < 0 || y >= rows) return false; for (let i = Math.max(0, x - 1); i <= Math.min(cols - 1, x + w); i++) if (g.mark[y * cols + i] !== 0) return false; return true }
  const cell = (s: (typeof seen)[number], w: number) => ({ cx: Math.round((s.x - w + 0.5) / 2), cy: Math.round((s.y - 1.5) / 4) })
  for (const s of [...seen].sort((p, q) => q.z - p.z)) {
    if (s.a.parent === undefined) continue
    const label = s.size > 6 ? ` ${core(s.a)} ` : core(s.a), w = [...label].length, { cx, cy } = cell(s, w)
    if (!isFree(cx, cy, w)) continue
    if (s.a.state === 'run') g.text(cx, cy, label, { ink: c.glow, bold: true })
    else { const sign = label.trimEnd().length - 1; g.text(cx, cy, label.slice(0, sign), { ink: s.near > 0.4 ? c.text : c.dim, bold: true }); g.text(cx + sign, cy, label.slice(sign), { ink: s.a.state === 'done' ? 'success' : 'error', bold: true }) }
  }
  if (isMini) return g.runs(ramp(c))
  // Claude's light stays free of names too.
  const isClear = (x: number, y: number, w: number) => isFree(x, y, w) && (Math.abs(y * 4 + 1.5 - my) > glow + 1 || x * 2 > mx + glow + 1 || (x + w) * 2 < mx - glow - 1)
  const longest = cols > 80 ? 26 : 14, first = (s: (typeof seen)[number]) => (s.a.id === hover ? 0 : s.a.id === chosen ? 1 : s.a.parent === undefined ? 2 : s.a.state === 'run' ? 3 : 4)
  for (const s of [...seen].sort((p, q) => first(p) - first(q) || p.a.n - q.a.n)) {
    if (many > 20 && cols <= 80 && first(s) > 2) break
    const text = cut(s.a.name, longest), w = cells(text), { cx, cy } = cell(s, 1), { body } = s, isMain = s.a.parent === undefined
    const side = Math.ceil((s.size + 2) / 2) + 1, at = (to: number) => (isMain ? Math.round((s.x - w) / 2) : to > 0 ? cx + side : cx - side - w + 1), y = isMain ? cy + Math.ceil(s.size / 4) + 1 : cy
    // A name keeps its side as long as it can and fades in on the other one: it never jumps over its number.
    if (!isClear(at(body.side), y, w)) { body.side = body.side === 1 ? -1 : 1; if (v.time > 0) body.shown = many > 8 ? -2 : 0; if (isMain || !isClear(at(body.side), y, w)) continue }
    // In a crowd a name waits until its place stays free, or it would flicker.
    if (body.shown <= 0 && first(s) > 1) continue
    const isPicked = s.a.id === chosen || s.a.id === hover, lit = isMain ? 1 : (s.a.state === 'run' ? 0.55 + 0.45 * s.near : 0.35 + 0.2 * s.near)
    g.text(at(body.side) - 1, y, ` ${text} `, { ink: mix(c.line, c.text, Math.round(lit * Math.max(0.3, body.shown) * 8) / 8) })
    if (isPicked) g.text(at(body.side), y, text, { ink: c.glow, bold: true, under: true })
  }
  return g.runs(ramp(c), cols > 80 || many > 20 ? 3 : 2)
}
