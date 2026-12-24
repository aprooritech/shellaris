// How long something has been running, ticking by itself so nothing else has to be drawn again.
import type { ClientSurface } from 'claude-code'

import { dauer } from './ui'

export default function Clock(p: { before: string; start: number; room: number }, s: ClientSurface<number>) {
  if (s.state === undefined) {
    s.setState(Date.now())
    s.every(1000, () => { if (s.isWindowFocused) s.setState(Date.now()) })
  }
  return s.elements.Text({ dimColor: true, wrap: 'truncate-end', children: `${p.before}${dauer((s.state ?? Date.now()) - p.start)}`.padStart(p.room) })
}
