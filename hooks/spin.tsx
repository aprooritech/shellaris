import type { ClientSurface } from 'claude-code'

const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'

export default function Spin(p: { color: string }, s: ClientSurface<number>) {
  if (s.state === undefined) {
    s.setState(0)
    s.every(100, () => { if (s.isWindowFocused && !s.isMotionReduced) s.setState((s.state ?? 0) + 1) })
  }
  return s.elements.Text({ color: p.color, children: SPIN[(s.state ?? 0) % SPIN.length]! })
}
