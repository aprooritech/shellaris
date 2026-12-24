// The "Netz" tab: every agent at work as a light in the network, and under the picture who does what and waits for whom.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, On, RenderElement, RenderInput } from 'claude-code'

import type { Neuron } from './brain-shape'
import type { AgentNode, Task } from '../types'
import { many, t } from './i18n'
import { button } from './pill'
import { P, S } from './settings'
import { readAgents, readTasks } from './state'
import { cells, cut, dauer, ICON, kilo, pad, PANEL } from './ui'

const brain = atom({ plugin: 'shellaris', key: 'brain' } as const, { selected: null }, { shape: 'brain-1' })
function select($: EngineInterface, id: string | null) { return update($, brain, b => ({ selected: b.selected === id ? null : id })) }

export type Row = { agent: AgentNode; n: number; depth: number; waits: number }

/** Main and its agents in the order of a family tree, numbered; with many, the running ones and the newest finished. */
export function family(list: AgentNode[], max = 14): { rows: Row[]; hidden: number } {
  const [main, ...rest] = list
  if (main === undefined) return { rows: [], hidden: 0 }
  const keep = new Set(rest.filter(a => a.state === 'run').map(a => a.id))
  for (const a of [...rest].sort((a, b) => (b.end ?? 0) - (a.end ?? 0))) if (keep.size < max) keep.add(a.id)
  // Nobody hangs in the air: whoever started a kept one is kept as well.
  for (const id of keep) { const up = rest.find(a => a.id === id)?.parent; if (up !== undefined && rest.some(a => a.id === up)) keep.add(up) }
  const rows: Row[] = [], seen = new Set<string>()
  const add = (a: AgentNode, depth: number) => {
    if (seen.has(a.id)) return
    seen.add(a.id)
    const kids = rest.filter(k => keep.has(k.id) && (k.parent === a.id || (a === main && !list.some(p => p.id === k.parent))))
    rows.push({ agent: a, n: rows.length, depth, waits: kids.filter(k => k.state === 'run').length })
    for (const k of kids) add(k, depth + 1)
  }
  add(main, 0)
  return { rows, hidden: rest.length - (rows.length - 1) }
}

/** What the picture needs to know of each. */
export const neurons = (rows: Row[]): Neuron[] => rows.map(({ agent: a, n }) => ({
  id: a.id, n, name: a.label, state: a.state, isTool: a.tool !== undefined, doing: a.doing ?? '',
  ...(a.id === 'main' ? {} : { parent: rows.some(r => r.agent.id === a.parent) ? a.parent : 'main' }),
}))

/** How many tasks in a row have to be done before this one can start. */
export function depthOf(task: Task, all: Task[], seen: string[] = []): number {
  const before = all.filter(t => task.waits.includes(t.id) && !seen.includes(t.id))
  return before.length === 0 ? 0 : 1 + Math.max(...before.map(t => depthOf(t, all, [...seen, task.id])))
}

// Asked anew for each drawing: the accent changes with the theme.
const sign = () => ({ run: { icon: ICON.laeuft, color: P.accent }, done: { icon: ICON.ok, color: 'success' }, fail: { icon: ICON.fehler, color: 'error' } })
const job = () => ({ open: { icon: ICON.ring, color: P.dim }, run: { icon: ICON.laeuft, color: P.accent }, done: { icon: ICON.ok, color: 'success' } })

export async function drawBrain($: EngineInterface, e: RenderInput<'Pane'>): Promise<RenderElement> {
  const { Box, Button, Text } = $.ui.resolve(e)
  const [{ selected }, all, tasks] = await Promise.all([read($, brain), readAgents($), readTasks($)])
  const { rows, hidden } = family(all), busy = rows.filter(r => r.agent.id !== 'main' && r.agent.state === 'run').length
  const isFull = e.props.placement === 'full', total = e.props.bodyColumns, isBeside = total >= 80 && e.surface === 'terminal'
  const list = isBeside ? Math.min(56, Math.floor(total * 0.42)) : total, width = list - 3
  const columns = isBeside ? total - list - 2 : total, height = e.props.scroll.bodyRows
  const tall = isFull ? height - 4 : Math.max(8, Math.min(Math.round(columns * 0.43) + 1, isBeside ? height - 4 : Math.floor(height * 0.58)))

  let picture: RenderElement | false = false
  if (e.surface === 'terminal') {
    const { Client } = $.ui.resolve(e)
    picture = <Client key="hirn" module="./brain-view.tsx" props={{ agents: neurons(rows), chosen: selected, columns, rows: tall, style: S.netz, colours: P, isMoving: S.bewegung }} width={columns} height={tall} />
  }
  const time = (a: AgentNode, before: string, room: number) => {
    if (a.state !== 'run' || e.surface !== 'terminal') return <Text color={P.dim}>{before}{a.start === 0 ? '' : dauer((a.end ?? Date.now()) - a.start)}</Text>
    const { Client } = $.ui.resolve(e)
    return <Client key={`zeit:${a.id}`} module="./clock.tsx" props={{ before, start: a.start, room }} width={room} height={1} />
  }
  const run = (rows.find(r => r.agent.id === selected))?.agent
  const card = (a: AgentNode, waits: number) => {
    const from = rows.find(r => r.agent.id === a.parent)?.agent.label
    const line = (name: string, text: string) => <Text wrap="truncate-end"><Text color={P.dim}>{pad(name, 12)}</Text>{text}</Text>
    return (
      <Box flexDirection="column" borderStyle="round" borderColor={P.accent} paddingX={1} width={width}>
        {a.id !== 'main' && line(t('Kind'), a.run ? t('Agent of a workflow') : a.type || t('Agent'))}
        {line(a.state === 'run' ? t('Doing') : t('Last'), a.doing ?? (a.state === 'run' ? t('thinking') : t('nothing')))}
        {waits > 0 && line(t('Waits for'), many(waits, '{0} agent', '{0} agents'))}
        {from !== undefined && line(t('From'), from)}
        {line(t('Steps'), `${a.calls}${a.tokens > 0 ? ` · ${kilo(a.tokens)} Tokens` : ''}`)}
        {a.run === undefined && (
          <Button key={`ansehen:${a.id}`} plain onPress={async () => { const r = await $.ui.view(a.id === 'main' ? {} : { agentId: a.id }); if (r.deny !== undefined) $.ui.toast(t('This agent can no longer be opened')) }}>
            <Text backgroundColor={P.raised} color={P.text}> {a.id === 'main' ? t('Back to the chat') : t('Read along')} </Text>
          </Button>
        )}
      </Box>
    )
  }
  const lines = rows.map(({ agent: a, n, depth, waits }) => {
    const { icon, color } = a.id === 'main' && a.state !== 'run' ? { icon: ICON.claude, color: P.accent } : sign()[a.state]
    const before = a.tokens > 0 ? `${kilo(a.tokens)} · ` : '', room = cells(before) + 12, indent = depth > 1 ? `${'  '.repeat(depth - 2)}└ ` : ''
    const name = cut(`${n === 0 ? '' : `${n} `}${a.label}`, width - room - cells(indent) - 3)
    const now = a.state === 'run' ? (waits > 0 && a.tool === undefined ? t('waits for {0}', many(waits, '{0} agent', '{0} agents')) : a.doing ?? t('thinking')) : ''
    return (
      <Box flexDirection="column">
        <Box justifyContent="space-between" width={width}>
          <Button key={`agent:${a.id}`} plain onPress={() => select($, a.id)}>
            <Text color={P.line}>{indent}</Text><Text color={color}>{icon}</Text> <Text bold={a.state === 'run'} color={a.state === 'run' ? P.text : P.soft}>{name}</Text>
          </Button>
          <Box width={room} justifyContent="flex-end">{time(a, before, room)}</Box>
        </Box>
        {now !== '' && <Text color={P.dim} wrap="truncate-end">{' '.repeat(cells(indent) + 2)}{cut(now, width - cells(indent) - 2)}</Text>}
        {run?.id === a.id && card(a, waits)}
      </Box>
    )
  })
  const jobs = tasks.map(task => {
    const { icon, color } = job()[task.state], open = task.waits.filter(id => tasks.some(x => x.id === id && x.state !== 'done')), depth = Math.min(4, depthOf(task, tasks))
    const note = task.state !== 'done' && open.length > 0 ? ` ${t('waits for {0}', open.join(', '))}` : '', before = depth > 0 ? `${'  '.repeat(depth - 1)}└ ` : ''
    return <Text wrap="truncate-end"><Text color={P.line}>{before}</Text><Text color={color}>{icon}</Text> <Text color={task.state === 'done' ? P.dim : P.text}>{task.id} {cut(task.title, Math.max(8, width - cells(before) - cells(note) - cells(task.id) - 4))}</Text><Text color={P.dim}>{note}</Text></Text>
  })
  const words = (
    <Box flexDirection="column" overflowY="scroll" paddingRight={3}>
      {lines}
      {hidden > 0 && <Text color={P.dim}>… {t('{0} earlier', hidden)}</Text>}
      {rows.length === 1 && <Box marginTop={1}><Text color={P.dim}>{t('No agents at work yet. Tell Claude, for example: “Use several agents at once.”')}</Text></Box>}
      {jobs.length > 0 && <Box marginTop={1}><Text bold>{t('Tasks')} <Text color={P.dim}>{t('{0} of {1} done', tasks.filter(x => x.state === 'done').length, tasks.length)}</Text></Text></Box>}
      {jobs}
    </Box>
  )
  const size = () => $.ui.open(isFull ? PANEL : { ...PANEL, placement: 'full' })
  return (
    <Box flexDirection="column">
      <Box justifyContent="space-between" width={total - 2}>
        <Text bold={busy > 0} color={busy > 0 ? P.accent : P.dim}>{busy === 0 ? t('All quiet') : many(busy, '{0} agent at work', '{0} agents at work together')}</Text>
        {e.surface === 'terminal' && button({ Box, Button, Text }, 'gross', isFull ? `◱ ${t('Small')}` : `◳ ${t('Large')}`, size, { ground: P.raised, ink: P.text })}
      </Box>
      {isBeside ? <Box gap={2}>{picture}<Box flexDirection="column" width={list} height={tall}>{lines.slice(0, Math.max(1, tall - jobs.length - 3))}{jobs.length > 0 && <Text> </Text>}{jobs}</Box></Box> : picture}
      {!isBeside && words}
    </Box>
  )
}

export function registerBrain(on: On) {
  on('ui.message', { element: 'hirn' }, async ($, e, next) => {
    const id = (e.data as { select?: unknown } | null)?.select
    if (typeof id === 'string' && (await readAgents($)).some(a => a.id === id)) await select($, id)
    return next(e)
  })
}
