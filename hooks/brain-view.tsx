// The living picture: keeps the clock, the mouse and what moves; net-shape.ts and brain-shape.ts know how it looks.
import type { ClientSurface } from 'claude-code'

import { cloud, move, paint, place } from './brain-shape'
import type { Cloud, Life, Neuron, Plan } from './brain-shape'
import { draw, live, net, step } from './net-shape'
import type { Live, Net } from './net-shape'
import type { Palette } from './settings'
import { cut } from './ui'

type Props = { agents: Neuron[]; chosen: string | null; columns: number; rows: number; style: Net['style'] | 'gehirn'; colours: Palette; isMoving: boolean; isMini?: boolean }
type State = {
  /** `drawn` is the frame last moved on to: a redraw for the mouse moves nothing. */
  frame: number; drawn: number; hover: string | null; isBusy: boolean; isStill: boolean
  net?: Net; live?: Live
  cloud?: Cloud; plan?: Plan; who: string; lives: Map<string, Life>
}

/** The clock's step; at work every one is a frame, at rest every second one. */
const TICK = 75

export default function BrainView(p: Props, s: ClientSurface<State>) {
  const { Box, Text } = s.elements
  if (s.state === undefined) {
    const first: State = { frame: 0, drawn: 0, hover: null, isBusy: true, isStill: false, who: '', lives: new Map() }
    s.setState(first)
    s.every(TICK, () => {
      const v = s.state ?? first
      // Nobody looking, or nothing may move: it rests.
      if (!s.isWindowFocused || v.isStill) return
      if (v.isBusy || v.frame % 2 === 1) s.setState({ ...v, frame: v.frame + 1 })
      else v.frame++
    })
    s.onPointer(e => {
      const v = s.state ?? first
      let near: string | null = null, best = 6
      for (const o of v.live?.spots ?? v.plan?.spots.values() ?? []) {
        const d = Math.hypot(e.x * 2 + 1 - o.x, e.y * 4 + 2 - o.y) - o.r
        if (d < best) { best = d; near = o.id }
      }
      if (e.type === 'leave') near = null
      if (e.type === 'down' && near !== null) s.post({ select: near })
      if (near !== v.hover) s.setState({ ...v, hover: near })
    })
  }
  const v = s.state
  if (v === undefined || p.columns < 12 || p.rows < 6) return <Text> </Text>

  // The last row is for the words under the pointer; the mini hears none.
  const isMini = p.isMini === true, rows = p.rows - (isMini ? 0 : 1), isStill = v.isStill = !p.isMoving || s.isMotionReduced, c = p.colours
  let picture
  if (p.style === 'gehirn') {
    v.live = undefined
    if (v.cloud === undefined || v.cloud.base.cols !== p.columns || v.cloud.base.rows !== rows) {
      // The shape in one step, the places in the next: neither alone comes near the second a drawing may take.
      s.setState({ ...v, cloud: cloud(p.columns, rows), plan: undefined })
      return <Text> </Text>
    }
    const who = p.agents.map(a => `${a.id}${a.state}${a.name}`).join()
    if (v.plan === undefined || v.who !== who) { v.plan = place(p.agents, v.cloud, isMini ? 0 : p.columns > 80 ? 26 : 14, v.plan); v.who = who }
    v.isBusy = move(p.agents, v.plan, v.lives, v.cloud.scale)
    // The brain names its colours by the theme; here they become the chosen palette's.
    const own: Record<string, string> = { claude: c.accent, claudeShimmer: c.accent2, promptBorder: c.line, subtle: c.line, inactive: c.dim, inactiveShimmer: c.soft, text: c.text }
    picture = paint(v.cloud, v.plan, p.agents, v.lives, v.frame, p.chosen, v.hover, isMini).runs().map(row => row.map(r => ({ ...r, ...(r.ink ? { ink: own[r.ink] ?? r.ink } : {}) })))
  } else {
    if (v.net === undefined || v.live === undefined || v.net.style !== p.style || v.net.grid.cols !== p.columns || v.net.grid.rows !== rows) {
      const made = net(p.style, p.columns, rows, isMini), old = v.live, next = live(made)
      // Another size or style: who is there stays there, only the points are new.
      if (old !== undefined) { next.turn = old.turn; next.time = old.time; for (const [id, b] of old.bodies) next.bodies.set(id, { ...b, near: [] }) }
      // The points in one step, the picture in the next, as above.
      s.setState({ ...v, net: made, live: next })
      return <Text> </Text>
    }
    step(v.net, v.live, p.agents, v.drawn === v.frame ? 0 : v.isBusy ? 1 : 2, isStill)
    v.drawn = v.frame
    picture = draw(v.net, v.live, p.agents, c, p.chosen, v.hover)
    v.isBusy = p.agents.some(a => a.state === 'run') || v.live.waves.length > 0 || v.live.sparks.length > 0
  }
  const at = p.agents.find(a => a.id === v.hover)
  return (
    <Box flexDirection="column">
      {picture.map(row => <Text wrap="truncate-end">{row.length === 0 ? ' ' : row.map(r => <Text color={r.ink || undefined} bold={r.bold} underline={r.under}>{r.text}</Text>)}</Text>)}
      {!isMini && <Text color={c.dim} wrap="truncate-end">{at ? cut(`${at.name}${at.doing ? ` · ${at.doing}` : ''}`, p.columns) : ' '}</Text>}
    </Box>
  )
}
