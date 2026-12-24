// Quiet backgrounds, each a pure function of time: stars, signs, waves, snow, rain, embers, northern lights, threads, a retro grid. All dim enough to read in front of.
import type { ClientSurface } from 'claude-code'

import type { Run } from './brain-shape'
import { dice, Grid, mix } from './net-shape'
import type { Palette, Settings } from './settings'

export type Style = Exclude<Settings['grund'], 'aus'>
type Props = { style: string; columns: number; rows: number; colours: Palette; isMoving: boolean; force: number }
type Scene = {
  /** Milliseconds between two frames: only as often as each one needs. */
  pace: number
  /** Light `i` of 0 to 7, faint to bright, as a colour. */
  ink: (c: Palette, i: number, force: number) => string
  /** `w` and `h` count dots, two by four to a cell. */
  paint: (g: Grid, w: number, h: number, t: number, rnd: () => number, c: Palette, force: number) => void
}

const SIGNS = '0123456789<>{}[]=+*#/\\|;:$%&'
/** A number from 0 to 1 that depends on two others and on nothing else: where drop `i` falls in its round `n`. */
const luck = (i: number, n: number) => (Math.imul((i + 1) * 7919 + n * 104729, 2654435761) >>> 0) / 4294967296
const pale: Scene['ink'] = (c, i, force) => mix(mix(c.surface, c.line, 0.7), c.glow, ((i + 1) / 9) * force)

/** The part of the grid that stands still, kept for as long as the window keeps its size. */
let still: Grid | undefined
function ground(cols: number, rows: number): Grid {
  if (still?.cols === cols && still.rows === rows) return still
  const g = (still = new Grid(cols, rows)), w = cols * 2, h = rows * 4, far = Math.floor(h * 0.66), room = h - far, mid = w / 2, r = h * 0.27
  // Towards the horizon every second, then every fourth line ends, before they run together; each is cut at the edge of the window.
  for (let k = 0; k < 9; k++) {
    const wide = k * 46, from = k % 4 === 0 ? 0.13 : k % 2 === 0 ? 0.24 : 0.42, to = Math.min(1, (mid - 1) / wide)
    if (to > from) for (const side of [-1, 1]) g.line(mid + side * wide * from, far + room * from, mid + side * wide * to, far + room * to, 2, 2)
  }
  for (let x = 0; x < w; x++) g.dot(x, far, 4)
  // The gaps between the lines of the sun grow towards the horizon.
  for (let up = r - 1, gap = 2; up > 2; up -= gap, gap += 0.5) for (let x = Math.sqrt(r * r - up * up), at = -x; at <= x; at++) g.dot(mid + at, far - up, 5 + (up / r) * 3)
  return g
}

const SCENES: Record<Style, Scene> = {
  sterne: { pace: 200, ink: pale, paint(g, w, h, t, rnd) {
    for (let i = 0; i < (g.cols * g.rows) / 42; i++) {
      // Three depths: the near ones are fewer, brighter and drift faster.
      const depth = i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0, x = (rnd() * w + w - ((t * [0.25, 0.6, 1.3][depth]!) % w)) % w, y = rnd() * h, phase = rnd() * 6.3
      const light = [2, 3, 5][depth]! + (Math.sin(t * 0.5 + phase) > 0.8 ? 2 : 0)
      g.dot(Math.floor(x), y, light)
      if (depth === 2) g.dot(Math.floor(x) + 1, y, light)
    }
    // A shooting star about every eleven seconds, for one second.
    const nth = Math.floor(t / 11), now = t - nth * 11 - 5
    if (now > 0 && now < 1.2) {
      const luck = dice(nth * 7919 + 13); luck()
      const x = w * (0.25 + 0.7 * luck()) - now * 70, y = h * 0.5 * luck() + now * 26
      for (let i = 0; i < 26; i++) g.dot(x + i, y - i * 0.37, Math.max(1, (8 - i * 0.28) * Math.min(1, (1.2 - now) * 3)))
    }
  } },
  matrix: { pace: 160, ink: pale, paint(g, w, h, t, rnd, c, force) {
    const { cols, rows } = g
    for (let i = 0; i < cols / 6; i++) {
      const x = Math.floor((i + rnd() * 0.8) * 6), speed = 2.5 + rnd() * 3, long = 5 + Math.floor(rnd() * 8), round = rows + long + Math.floor(rnd() * rows), at = Math.floor(t * speed + rnd() * 999), head = at % round
      for (let k = 0; k < long; k++) {
        const y = head - k, turn = Math.floor(at / round)
        // Four lights only, so that a falling column changes few cells.
        if (y >= 0 && y < rows) g.text(x, y, SIGNS[(Math.imul(x * 131 + y + turn * 977, 2654435761) >>> 8) % SIGNS.length]!, { ink: mix(c.surface, c.accent, (k === 0 ? 0.6 : k < 3 ? 0.36 : k < 6 ? 0.24 : 0.16) * force) })
      }
    }
  } },
  wellen: { pace: 240, ink: (c, i, force) => mix(c.surface, mix(c.accent, c.accent2, i / 7), 0.4 * force), paint(g, w, h, t) {
    const top = h * 0.62, room = h * 0.38
    for (let wave = 0; wave < 7; wave++) for (let x = 0; x < w; x += wave < 3 ? 2 : 1) {
      const swell = Math.sin(x * 0.031 + t * (0.3 + wave * 0.05) + wave * 0.55) * 0.13 + Math.sin(x * 0.013 - t * 0.19 + wave * 0.4) * 0.1
      g.dot(x, top + room * (0.2 + wave * 0.1 + swell), 1 + Math.min(7, Math.floor((x / w) * 8)))
    }
  } },
  schnee: { pace: 200, ink: pale, paint(g, w, h, t, rnd) {
    for (let i = 0; i < (g.cols * g.rows) / 45; i++) {
      const depth = i % 8 === 0 ? 2 : i % 3 === 0 ? 1 : 0, phase = rnd() * 6.3, light = [2, 4, 6][depth]!
      const x = (rnd() * w + w + Math.sin(t * (0.35 + depth * 0.1) + phase) * [2, 4, 7][depth]!) % w, y = (rnd() * h + t * [1.6, 3, 4.6][depth]!) % h
      g.dot(x, y, light)
      if (depth > 0) g.dot(x, y + 1, light)
      if (depth === 2) { g.dot(x - 1, y + 1, light); g.dot(x + 1, y + 1, light); g.dot(x, y + 2, light) }
    }
    // What has fallen lies in a low, loose drift.
    for (let x = 0; x < w; x++) {
      const deep = 5 + Math.sin(x * 0.021) * 2.5 + Math.sin(x * 0.053 + 1) * 1.5
      if (x % 2 === 0) g.dot(x, h - deep, 3)
      if (luck(x, 1) < 0.3) g.dot(x, h - deep * luck(x, 2), 1)
    }
  } },
  regen: { pace: 120, ink: (c, i, force) => mix(c.surface, mix(c.accent, c.glow, i / 14), ((i + 1) / 13) * force), paint(g, w, h, t, rnd) {
    for (let i = 0; i < g.cols / 4; i++) {
      const near = rnd(), speed = 26 + near * 20, long = 5 + near * 7, foot = h - 2 - Math.floor(rnd() * 10), round = h + 30, way = t * speed + rnd() * 9999, n = Math.floor(way / round), y = way - n * round, x = luck(i, n) * (w + h * 0.3)
      for (let k = 0; k < long; k++) if (y - k < foot) g.dot(x - (y - k) * 0.3, y - k, (k < long / 2 ? 2 : 1) + near * 4)
      // Every third drop ends in a small crown that opens and falls back.
      const age = (y - foot) / speed / 0.55
      if (i % 3 === 0 && age > 0 && age < 1) for (const side of [-1, 1]) {
        const at = x - foot * 0.3 + side
        g.dot(at + side * age * 5, foot - Math.sin(age * 3.1) * 4, 5 - age * 3)
        g.dot(at + side * age * 8, foot + 1, 4 - age * 3)
      }
    }
  } },
  glut: { pace: 160, ink: (c, i, force) => mix(c.surface, mix(c.accent, c.accent2, i / 7), (0.24 + i * 0.09) * force), paint(g, w, h, t, rnd) {
    for (let i = 0; i < (g.cols * g.rows) / 75; i++) {
      const phase = rnd() * 6.3, way = t / (6 + rnd() * 7) + rnd(), n = Math.floor(way), age = way - n, high = h * (0.25 + 0.7 * luck(i, n + 500)), isBig = i % 4 === 0
      const x = luck(i, n) * w + Math.sin(t * 0.8 + phase) * 5 * age + age * 9, y = h - 3 - high * age * (1.4 - 0.4 * age)
      const light = (isBig ? 8.5 : 6) * Math.min(1, age * 8) * (1 - age) + Math.sin(t * 1.7 + phase) * 0.7
      if (light < 1) continue
      g.dot(x, y, light)
      if (isBig) { g.dot(x + 1, y, light); g.dot(x, y + 1, light); g.dot(x + 1, y + 1, light); if (age < 0.6) { g.dot(x - 0.5, y + 4, Math.max(1, light - 3)); g.dot(x - 1, y + 7, Math.max(1, light - 4)) } }
    }
    // The bed they come from breathes.
    for (let x = 0; x < w; x += 2) if (luck(x, 3) < 0.6) g.dot(x, h - 1 - luck(x, 4) ** 2 * 5, 3 + Math.sin(x * 0.037 + t * 0.35) + Math.sin(x * 0.017 - t * 0.2))
  } },
  // Bright and in the first colour at the lower hem, faint and in the second towards the top.
  licht: { pace: 440, ink: (c, i, force) => mix(c.surface, mix(c.accent2, c.accent, i / 7), (0.1 + i * 0.05) * force), paint(g, w, h, t) {
    for (let veil = 0; veil < 2; veil++) for (let u = -20; u < w + 20; u += 4) {
      // Folds: the rays of a curtain stand closer where it turns.
      const x = u + Math.sin(u * 0.03 + t * 0.1 + veil * 2) * 13, hem = h * (0.27 + veil * 0.2 + Math.sin(u * 0.012 + t * 0.07 + veil * 2.6) * 0.09 + Math.sin(u * 0.041 - t * 0.09) * 0.03)
      const glow = 0.55 + 0.45 * Math.sin(u * 0.017 - t * 0.13 + veil * 3.4), long = h * (0.1 + 0.2 * glow) * (0.75 + 0.25 * Math.sin(u * 0.19 + t * 0.4))
      if (glow > 0.2) for (let k = 0, gap = 1.5; k < long; k += gap, gap += 0.12) g.dot(x, hem - k, 1 + 7 * glow * (1 - k / long))
    }
  } },
  // Threads in the first colour, the points they hang from in the second.
  faden: { pace: 240, ink: (c, i, force) => (i < 5 ? mix(c.surface, c.accent, (0.16 + i * 0.07) * force) : mix(c.surface, c.accent2, (0.3 + (i - 4) * 0.12) * force)), paint(g, w, h, t, rnd) {
    const n = Math.min(90, Math.floor((g.cols * g.rows) / 170)), reach = 46, wide = Math.min(22, w / 8), high = Math.min(14, h / 8), X: number[] = [], Y: number[] = []
    for (let i = 0; i < n; i++) {
      // Each sways around a home of its own, spread evenly: no corner stays empty, nobody leaves the window.
      X.push(wide + ((i + 0.5) / n) * (w - 2 * wide) + Math.sin(t * (0.04 + rnd() * 0.06) + rnd() * 6.3) * wide)
      Y.push(high + ((i * 0.618034) % 1) * (h - 2 * high) + Math.sin(t * (0.04 + rnd() * 0.04) + rnd() * 6.3) * high)
      for (let j = 0; j < i; j++) {
        const dx = X[i]! - X[j]!, dy = Y[i]! - Y[j]!, d = Math.sqrt(dx * dx + dy * dy)
        if (d < reach) g.line(X[i]!, Y[i]!, X[j]!, Y[j]!, 1 + (1 - d / reach) * 4.9, d > reach * 0.6 ? 3 : d > reach * 0.35 ? 2 : 1)
      }
      const light = i % 4 === 0 ? 8 : 6
      g.dot(X[i]!, Y[i]!, light); g.dot(X[i]! + 1, Y[i]!, light)
      if (i % 4 === 0) { g.dot(X[i]!, Y[i]! + 1, light); g.dot(X[i]! + 1, Y[i]! + 1, light) }
    }
  } },
  // The grid in the first colour, the sun in the second.
  raster: { pace: 160, ink: (c, i, force) => (i < 4 ? mix(c.surface, c.accent, (0.17 + i * 0.08) * force) : mix(c.surface, c.accent2, (0.2 + (i - 4) * 0.09) * force)), paint(g, w, h, t) {
    const base = ground(g.cols, g.rows), far = Math.floor(h * 0.66), room = h - far
    g.bits.set(base.bits); g.level.set(base.level)
    for (let j = 0; j < 7; j++) {
      const s = 1.3 / (1.3 + j + 1 - ((t * 0.3) % 1)), y = far + room * s
      for (let x = 0; x < w; x++) g.dot(x, y, 1 + s * 3)
    }
  } },
}

/** One frame, `t` in seconds. The same `t` always gives the same picture. */
export function backdrop(style: Style, cols: number, rows: number, t: number, c: Palette, force = 1): Run[][] {
  const g = new Grid(cols, rows), scene = SCENES[style]
  scene.paint(g, cols * 2, rows * 4, t, dice(5946), c, force)
  return g.runs(['', ...Array.from({ length: 8 }, (_, i) => scene.ink(c, i, force))], 0)
}

/** Rows at the bottom that belong to the bar, the prompt and what stands below it. */
const FOOT = 12

export default function Background(p: Props, s: ClientSurface<{ t: number; isStill: boolean }>) {
  const { Box, Text } = s.elements, style: Style = p.style in SCENES ? (p.style as Style) : 'sterne'
  if (s.state === undefined) {
    s.setState({ t: 20, isStill: false })
    s.every(SCENES[style].pace, () => { if (s.state !== undefined && s.isWindowFocused && !s.state.isStill) s.setState({ ...s.state, t: s.state.t + SCENES[style].pace / 1000 }) })
  }
  if (s.state !== undefined) s.state.isStill = !p.isMoving || s.isMotionReduced
  return (
    <Box flexDirection="column">
      {backdrop(style, p.columns, Math.max(1, p.rows - FOOT), s.state?.t ?? 20, p.colours, p.force).map(row => <Text wrap="truncate-end">{row.length === 0 ? ' ' : row.map(r => <Text color={r.ink}>{r.text}</Text>)}</Text>)}
    </Box>
  )
}
