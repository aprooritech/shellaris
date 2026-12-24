// The "Connectors" tab: what Claude is connected to (MCP servers, whoever set them up), how each of them stands and what it can do there.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, On, RenderElement, RenderInput } from 'claude-code'

import type { Plug } from '../types'
import { later, many, t } from './i18n'
import { button } from './pill'
import { P } from './settings'
import { readTab } from './state'
import { cells, cut, ICON, PANEL } from './ui'

const plugs = atom({ plugin: 'shellaris', key: 'stecker' } as const, { list: null, open: null }, { shape: 'stecker-1' })

const STATE = {
  on: { icon: ICON.punkt, color: 'success', word: '', say: '' },
  auth: { icon: ICON.warnung, color: 'warning', word: later('sign in'), say: later('Needs you to sign in once.') },
  failed: { icon: ICON.fehler, color: 'error', word: later('out of reach'), say: later('Does not answer right now.') },
  off: { icon: ICON.ring, color: undefined, word: later('off'), say: later('Is switched off.') },
} as const

/** The name a person knows a server by, and whose it is: `claude.ai Canva`, `plugin:playwright:playwright`, `my-server`. */
export function named(server: string): Pick<Plug, 'name' | 'group'> {
  const plugin = /^plugin:([^:]+):(.+)$/.exec(server)
  if (plugin) return { name: plugin[1]!.includes(plugin[2]!) ? plugin[2]! : `${plugin[1]} · ${plugin[2]}`, group: 'plugins' }
  return /^claude(\.ai |-)/.test(server) ? { name: server.replace(/^claude(\.ai |-)/, '').replace(/^./, c => c.toUpperCase()), group: 'claude' } : { name: server, group: 'own' }
}

/** Its tools by their bare names; the engine writes a server's name into them with every other sign as an underscore, so one name may begin another. */
export function toolsOf(server: string, tools: readonly string[], servers: readonly string[] = []): string[] {
  const start = (s: string) => `mcp__${s.replace(/[^\w-]/g, '_')}__`, before = start(server), longer = servers.map(start).filter(s => s.length > before.length && s.startsWith(before))
  return tools.filter(n => n.startsWith(before) && !longer.some(s => n.startsWith(s))).map(n => n.slice(before.length).replace(/_/g, ' '))
}

/** Every server heard of: in this chat as Claude Code joins it, and in earlier ones, since one that is switched off is not joined. */
const known = new Set<string>()
let isLooking = false

/** Asks how each of them stands; that dials, switches and signs in nothing. */
async function look($: EngineInterface) {
  if (isLooking) return
  isLooking = true
  try {
    // Each project has servers of its own, and another chat may stand in another one.
    const place = `stecker:${await $.session.root()}`, kept = await $.store.get(place).catch(() => undefined), tools = (await $.tool.list()).map(x => x.name)
    for (const s of Array.isArray(kept) ? kept : []) if (typeof s === 'string') known.add(s)
    const list = (await Promise.all([...known].map(async (server): Promise<Plug | undefined> => {
      const r = await $.mcp.connect(server).catch(() => undefined)
      if (r === undefined || (!r.isConnected && r.reason === 'unlisted')) return undefined
      const state = r.isConnected ? 'on' : r.reason === 'auth' ? 'auth' : r.reason === 'failed' ? 'failed' : 'off'
      return { server, ...named(server), state, tools: state === 'on' ? toolsOf(server, tools, [...known]) : [] }
    }))).filter(p => p !== undefined).sort((a, b) => a.name.localeCompare(b.name))
    if (JSON.stringify(list) !== JSON.stringify((await read($, plugs)).list)) await update($, plugs, s => ({ ...s, list }))
    const names = list.map(p => p.server).sort()
    if (JSON.stringify(names) !== JSON.stringify(kept)) await $.store.set(place, names)
  } finally { isLooking = false }
}

/** Claude Code's own list, where one signs in, switches off and on, and removes. */
async function manage($: EngineInterface, name?: string) {
  if (name !== undefined) $.ui.toast(t('Pick “{0}” in the list and press Enter', name), { timeoutMs: 9000 })
  await $.command.run({ command: 'mcp', args: '' }).catch(() => $.ui.toast(t('That works once Claude is done')))
  void look($).catch(() => {})
}

const GROUPS: [Plug['group'], string][] = [['claude', 'claude.ai'], ['plugins', later('Plugins')], ['own', later('Your own')]]
const MORE = 'https://claude.ai/customize/connectors'

export async function drawConnectors($: EngineInterface, e: RenderInput<'Pane'>): Promise<RenderElement> {
  const { Box, Button, Link, Text } = $.ui.resolve(e), { list, open } = await read($, plugs), width = e.props.bodyColumns - 3
  if (list === null) return <Text color={P.dim}>{t('Looking …')}</Text>
  const pill = (key: string, label: string, onPress: () => Promise<unknown>, isMain = false) => button({ Box, Button, Text }, key, label, onPress, isMain ? { ground: P.accent, ink: P.on, isBold: true } : { ground: P.raised, ink: P.text })
  const count = (s: Plug['state']) => list.filter(p => p.state === s).length, [before, after] = t('Add new ones at {0}', '\0').split('\0')
  const row = (p: Plug) => {
    const s = STATE[p.state], note = p.state === 'on' ? (p.tools.length > 0 ? many(p.tools.length, '{0} tool', '{0} tools') : '') : t(s.word), isOpen = open === p.server
    const name = cut(p.name, width - cells(note) - 6), gap = ' '.repeat(Math.max(1, width - 4 - cells(name) - cells(note)))
    return (
      <Box flexDirection="column">
        <Button key={`stecker:${p.server}`} plain onPress={() => update($, plugs, x => ({ ...x, open: x.open === p.server ? null : p.server }))}>
          <Text color={s.color ?? P.dim}>{s.icon}</Text> <Text color={p.state === 'off' ? P.dim : P.text}>{name}</Text>{gap}<Text color={p.state === 'on' ? P.dim : s.color ?? P.dim}>{note}</Text> <Text color={P.accent}>{isOpen ? ICON.auf : ICON.zu}</Text>
        </Button>
        {isOpen && (
          <Box flexDirection="column" paddingLeft={2} marginBottom={1} width={width}>
            {p.state === 'on'
              ? <Text color={P.dim}>{p.tools.slice(0, 24).map(n => n.replace(/ /g, '\u00a0')).join('  ·  ')}{p.tools.length > 24 ? `  ·  … ${t('{0} more', p.tools.length - 24)}`.replace(/(?<=….*) /g, '\u00a0') : ''}</Text>
              : <Box flexDirection="column" rowGap={1}><Text color={P.dim}>{t(s.say)}</Text><Box>{pill(`stecker-tun:${p.server}`, p.state === 'auth' ? t('Sign in') : t('Manage'), () => manage($, p.server), true)}</Box></Box>}
          </Box>
        )}
      </Box>
    )
  }
  return (
    <Box flexDirection="column">
      <Text bold color={P.accent}>{t('Connectors')}</Text>
      {list.length === 0 ? <Text color={P.dim}>{t('Nothing is connected yet.')}</Text> : (
        <Text wrap="truncate-end" color={P.dim}><Text color="success">{ICON.punkt}</Text> {t('{0} connected', count('on'))}{(['auth', 'failed'] as const).filter(s => count(s) > 0).map(s => <Text>{'   '}<Text color={STATE[s].color}>{STATE[s].icon}</Text> {count(s)}</Text>)}</Text>
      )}
      <Text> </Text>
      <Box flexDirection="column" overflowY="scroll" paddingRight={3}>
        {GROUPS.map(([group, title]) => [group, title, list.filter(p => p.group === group)] as const).filter(([, , of]) => of.length > 0).map(([, title, of]) => <Box flexDirection="column" marginBottom={1}><Text bold>{t(title)} <Text dimColor>{of.length}</Text></Text>{of.map(row)}</Box>)}
        <Box>{pill('stecker:verwalten', t('Manage'), () => manage($))}</Box>
        <Text> </Text>
        <Text color={P.dim} wrap="truncate-end">{before}<Link href={MORE}>claude.ai</Link>{after}</Text>
      </Box>
    </Box>
  )
}

export function startConnectors($: EngineInterface) {
  // They join over the first seconds, and later one may drop out or be signed in to elsewhere.
  for (const ms of [2500, 9000]) $.clock.after(ms, () => { void look($).catch(() => {}) })
  $.clock.every(5000, async () => { if ((await readTab($)) === 'konnektoren' && (await $.ui.panes()).some(p => p.id === PANEL.id && p.isShown)) await look($).catch(() => {}) })
}

export function registerConnectors(on: On) {
  on('mcp.connect', ($, e, next) => {
    // The mod's own is only for its question cards.
    if (!/^(plugin:)?shellaris(:|$)/.test(e.server)) known.add(e.server)
    return next(e)
  })
}
