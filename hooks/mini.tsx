// The network small and frameless in the top right corner while the side panel is folded away, with a few words on what is going on.
import type { EngineInterface, RenderElement, RenderInput } from 'claude-code'

import type { AgentNode, Live, Touched } from '../types'
import { family, neurons } from './brain'
import { t } from './i18n'
import { P, S } from './settings'
import { readAgents, readFold, readLive, readTouched } from './state'
import { base, cells, cut, ICON, PANEL } from './ui'

const WIDE = 34, TALL = 14, LINES = 4

export type Said = { icon: string; name: string; note: string; plus?: string; minus?: string }

/** At most four lines: who works at what, whoever writes a file first; when all is calm the last two files changed. */
export function said(agents: readonly AgentNode[], live: readonly Live[], touched: readonly Touched[]): Said[] {
  const { rows } = family([...agents]), run = rows.filter(r => r.agent.state === 'run')
  const file = (id: string) => live.find(l => (l.agent ?? 'main') === id)?.path
  // Claude waits for its agents while they work, so it gets a line only when it writes itself or is alone.
  const all = run.filter(r => r.n > 0 || run.length === 1 || file('main') !== undefined).map(({ agent: a, n }) => {
    const path = file(a.id), name = n === 0 ? a.label : `${n} ${a.label}`
    return { icon: path !== undefined ? ICON.stift : n === 0 ? ICON.claude : ICON.laeuft, name, note: path !== undefined ? base(path) : a.doing ?? t('thinking') }
  }).sort((a, b) => Number(b.icon === ICON.stift) - Number(a.icon === ICON.stift))
  if (all.length > LINES) return [...all.slice(0, LINES - 1), { icon: '', name: '', note: t('and {0} more', all.length - LINES + 1) }]
  if (all.length > 0) return all
  return touched.slice(-2).reverse().map(t => ({ icon: t.kind === 'new' ? ICON.neu : ICON.stift, name: base(t.path), note: '', ...(t.plus > 0 ? { plus: `+${t.plus}` } : {}), ...(t.minus > 0 ? { minus: `−${t.minus}` } : {}) }))
}

/** The columns the small network takes at the right of a window this big: none while the side panel is open, or where the corner cannot be spared. */
export async function miniRoom($: EngineInterface, columns: number, rows: number): Promise<number> {
  if (!S.mini || columns < 134 || rows < 24) return 0
  await readFold($)
  return (await $.ui.panes()).some(p => p.id === PANEL.id && p.isShown) ? 0 : WIDE + 2
}

/** For the 'Underlay' site. */
export async function drawMini($: EngineInterface, e: RenderInput<'Underlay'>): Promise<RenderElement | undefined> {
  if (e.surface !== 'terminal' || (await miniRoom($, e.props.columns, e.props.rows)) === 0) return undefined
  const { Box, Client, Text } = $.ui.resolve(e)
  const [agents, live, touched] = await Promise.all([readAgents($), readLive($), readTouched($)])
  return (
    <Box position="absolute" top={1} right={2} width={WIDE} flexDirection="column" alignItems="flex-end">
      <Client key="mini" module="./brain-view.tsx" props={{ agents: neurons(family(agents).rows), chosen: null, columns: WIDE, rows: TALL, style: S.netz, colours: P, isMoving: S.bewegung, isMini: true }} width={WIDE} height={TALL} />
      {said(agents, live, touched).map(l => {
        const tail = [l.plus, l.minus].filter(Boolean).join(' '), room = WIDE - 2 - (tail ? tail.length + 2 : 0)
        // With rows to spare who works stands in full, and what they do below.
        const isTwo = e.props.rows >= 40 && l.name !== '' && l.note !== '', name = cut(l.name, l.note && !isTwo ? Math.max(12, room - 3 - cells(l.note)) : room)
        const first = <Text wrap="truncate-end"><Text color={P.accent}>{l.icon}</Text> <Text color={P.soft}>{name}</Text><Text color={P.dim}>{l.note && !isTwo && cut(`${name && ' · '}${l.note}`, room - cells(name))}</Text><Text color="success">{l.plus && `  ${l.plus}`}</Text><Text color="error">{l.minus && `${l.plus ? ' ' : '  '}${l.minus}`}</Text></Text>
        return isTwo ? <Box flexDirection="column" width={WIDE}>{first}<Text wrap="truncate-end" color={P.dim}>  {cut(l.note, room)}</Text></Box> : first
      })}
    </Box>
  )
}
