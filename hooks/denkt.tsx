// The line that says Claude is at work: a light runs through the words, the seconds count by themselves.
import type { ClientSurface } from 'claude-code'

import { mix } from './start'
import { dauer } from './ui'

export type Denkt = { text: string; start: number; colors: [string, string, string]; dim: string; stop: string; isStill: boolean }
const SPIN = ['✦', '✧', '✦', '✶', '✸', '✶']

export default function Denkt(p: Denkt, s: ClientSurface<number>) {
  const { Text } = s.elements
  if (s.state === undefined) {
    s.setState(0)
    s.every(p.isStill || s.isMotionReduced ? 1000 : 120, () => { if (s.isWindowFocused) s.setState((s.state ?? 0) + 1) })
  }
  const isStill = p.isStill || s.isMotionReduced, t = isStill ? 0 : (s.state ?? 0), [a, b, glow] = p.colors, wide = p.text.length + 14, at = (t * 1.5) % wide
  const runs: RenderRun[] = []
  for (let i = 0; i < p.text.length; i += 2) {
    const base = mix(a, b, i / p.text.length), near = isStill ? 0 : Math.max(0, 1 - Math.abs(i - at + 4) / 5)
    runs.push({ text: p.text.slice(i, i + 2), color: near > 0 ? mix(base, glow, near) : base })
  }
  return (
    <Text wrap="truncate-end">
      <Text color={a}>{isStill ? '✦' : SPIN[(t >> 1) % SPIN.length]} </Text>
      {runs.map(r => <Text bold color={r.color}>{r.text}</Text>)}
      <Text color={p.dim}>{p.start > 0 ? `  ${dauer(Date.now() - p.start)}` : ''}  ·  {p.stop}</Text>
    </Text>
  )
}
type RenderRun = { text: string; color: string }
