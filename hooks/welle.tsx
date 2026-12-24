// A voice as one line that flows from right to left, now louder, now softer, while the microphone or a call is on.
import type { ClientSurface } from 'claude-code'

import { mix } from './net-shape'

/** How loud it is at dot column `n`: it swells and fades. */
const loud = (n: number) => 0.45 + 0.55 * Math.abs(Math.sin(n * 0.11))
/** The dots of a cell, from top to bottom: its left column, its right one. */
const DOTS = [[1, 2, 4, 64], [8, 16, 32, 128]]

/** The line at one moment: a dot in every column, two columns a cell. A step moves it by one column. */
export function line(cells: number, t: number): string {
  const dot = (column: number) => DOTS[column % 2]![Math.round(1.5 + 1.5 * loud(column + t) * Math.sin((column + t) * 0.62))]!
  return Array.from({ length: cells }, (_, i) => String.fromCharCode(0x2800 + dot(i * 2) + dot(i * 2 + 1))).join('')
}

/** `end` is the cell behind the line: a blank, or the half circle that closes the pill. */
type Props = { cells: number; ink: string; ground: string; end: string; isStill: boolean }
export default function Wave(p: Props, s: ClientSurface<number>) {
  const { Text } = s.elements
  if (s.state === undefined) {
    s.setState(0)
    if (!p.isStill) s.every(90, () => { if (s.isWindowFocused && !s.isMotionReduced) s.setState((s.state ?? 0) + 1) })
    s.onPointer(e => { if (e.type === 'down') s.post({ press: true }) })
  }
  const t = p.isStill ? 0 : (s.state ?? 0)
  // Louder is brighter, and at both ends the line fades into the ground instead of being cut off.
  const shade = (i: number) => mix(p.ground, p.ink, loud(i * 2 + t) * Math.min(1, (Math.min(i, p.cells - 1 - i) + 0.6) / 2.2))
  return <Text><Text backgroundColor={p.ground}>{[...line(p.cells, t)].map((c, i) => <Text color={shade(i)}>{c}</Text>)}</Text><Text color={p.ground} {...(p.end === ' ' ? { backgroundColor: p.ground } : {})}>{p.end}</Text></Text>
}
