// A file someone is writing right now: a spinner, and a band of light that glides over its name.
import type { ClientSurface } from 'claude-code'

const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'

export default function Shimmer(p: { text: string; note?: string; before?: string; accent: string; light: string; glow: string; line: string; isStill: boolean }, s: ClientSurface<number>) {
  const { Text } = s.elements
  if (s.state === undefined) {
    s.setState(0)
    s.every(100, () => { if (s.isWindowFocused && !s.isMotionReduced && !p.isStill) s.setState((s.state ?? 0) + 1) })
  }
  const t = s.state ?? 0, at = (t % (p.text.length + 12)) - 4
  // Five runs at most, so a frame costs few bytes.
  const run = (from: number, to: number) => p.text.slice(Math.max(0, from), Math.max(0, to))
  return (
    <Text wrap="truncate-end">
      <Text color={p.line}>{p.before ?? ''}</Text>
      <Text color={p.accent}>{SPIN[t % SPIN.length]} {run(0, at - 2)}</Text>
      <Text color={p.light}>{run(at - 2, at)}</Text>
      <Text bold color={p.glow}>{run(at, at + 2)}</Text>
      <Text color={p.light}>{run(at + 2, at + 4)}</Text>
      <Text color={p.accent}>{run(at + 4, p.text.length)}</Text>
      {p.note ? <Text dimColor> {p.note}</Text> : ''}
    </Text>
  )
}
