// The panel at the right: one pane with a tab for each part. Each tab's module draws its own body.
import type { EngineInterface, On } from 'claude-code'

import type { Tab } from '../types'
import { drawBrain } from './brain'
import { drawChats } from './chats'
import { drawConnectors } from './connectors'
import { drawFiles } from './files'
import { later, t } from './i18n'
import { drawOptions } from './options'
import { button, dropFocus, focused, readFocus, setFocus } from './pill'
import { loadSettings, P, S } from './settings'
import { drawStart } from './start'
import { folded, readAgents, readTab, setTab } from './state'
import { fit, ICON, PANEL } from './ui'

export const PANE = PANEL.id
/** In the order they stand; `word` is what the tab is called, also behind /shellaris. */
export const TABS: readonly { id: Tab; icon: string; word: string; hotkey: string; fkey: string }[] = [
  { id: 'dateien', icon: ICON.dateien, word: later('Files'), hotkey: '1', fkey: 'f3' },
  { id: 'gehirn', icon: ICON.gehirn, word: later('Network'), hotkey: '2', fkey: 'f4' },
  { id: 'chats', icon: ICON.chats, word: later('Chats'), hotkey: '3', fkey: 'f5' },
  { id: 'konnektoren', icon: ICON.konnektoren, word: later('Connectors'), hotkey: '4', fkey: 'f7' },
  { id: 'einstellungen', icon: ICON.optionen, word: later('Settings'), hotkey: '5', fkey: 'f6' },
]
// Where the surface seated the panel, as its last drawing said.
let seat = ''
/** Above the prompt or over the whole window the panel hides the bar, and with the keys it keeps the arrows from it. */
export async function makeRoom($: EngineInterface) {
  const pane = (await $.ui.panes()).find(p => p.id === PANE)
  if (!pane?.isShown || (seat === 'dock' && !pane.isFocused)) return
  await $.ui.close({ id: PANE })
  dropFocus('Pane')
  if (seat !== 'inline') await $.ui.open(PANEL)
  await folded($)
}

export async function showPanel($: EngineInterface, tab: Tab, withKeys: boolean) {
  await setTab($, tab)
  await $.ui.open(withKeys ? { ...PANEL, focus: true } : PANEL)
  await folded($)
  await $.store.set('panel', tab)
}

/** Folds the panel away; it stays so for the next chat too. */
async function foldPanel($: EngineInterface) {
  await $.ui.close({ id: PANE })
  dropFocus('Pane')
  await $.store.set('panel', 'zu')
  await folded($)
}

/** Opens the tab, or closes the panel when that tab is the one on show; by key it first takes the arrows (which it only gets while the prompt box is empty), then closes. */
export async function togglePanel($: EngineInterface, tab: Tab, withKeys: boolean) {
  const pane = (await $.ui.panes()).find(p => p.id === PANE)
  if (pane?.isShown && (await readTab($)) === tab && (!withKeys || pane.isFocused || (await $.prompt.read()).text !== '')) {
    await foldPanel($)
  } else await showPanel($, tab, withKeys)
}

export function registerPanel(on: On) {
  let isAsked = false

  // Opens where it was left last time (the files, the first time), and only where it docks beside the chat.
  // The logo is drawn once at the start of every session, the first place that says whether the layout is fullscreen.
  on('ui.render', { component: 'Welcome' }, ($, e, next) => {
    if (!isAsked && e.props.isLive && e.viewport?.isFullscreen === true) {
      isAsked = true
      void (async () => {
        // This runs before session.start has read what is stored.
        await loadSettings($)
        if (!S.panel) return
        const last = (await $.store.get('panel')) ?? 'dateien'
        if (TABS.some(t => t.id === last)) await showPanel($, last as Tab, false)
      })().catch(() => {})
    }
    return e.surface !== 'terminal' || !S.start || !e.props.isLive ? next(e) : drawStart($, e)
  })

  on('ui.close', { id: PANE }, async ($, e, next) => {
    if (e.origin.kind === 'person') await $.store.set('panel', 'zu')
    const r = await next(e)
    dropFocus('Pane')
    await folded($)
    return r
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    seat = e.props.placement
    await readFocus($)
    if (!e.props.isFocused) dropFocus('Pane')
    const tab = await readTab($)
    const busy = (await readAgents($)).filter(a => a.id !== 'main' && a.state === 'run').length
    // A column at the left stays free: the buttons reach one cell out there (see `calm`), and the line of the dock is not theirs.
    const inner = { ...e, props: { ...e.props, bodyColumns: e.props.bodyColumns - 1 } }
    // As many of them by name as fit, the open one first of all.
    const count = busy > 0 ? ` ${busy}` : '', named = (has: (id: Tab) => boolean) => TABS.map(it => `${it.icon}${has(it.id) ? ` ${t(it.word)}` : ''}${it.id === 'gehirn' ? count : ''}`)
    const labels = fit([named(() => true), named(id => id !== 'einstellungen'), named(id => id !== 'einstellungen' && id !== 'konnektoren'), named(id => id === tab), named(() => false)], e.props.bodyColumns - 6)
    return (
      <Box flexDirection="column" paddingLeft={1}>
        <Box justifyContent="space-between" paddingRight={2} backgroundColor={seat === 'inline' ? P.surface : undefined}><Box gap={1}>
          {TABS.map((it, i) => button({ Box, Button, Text }, `tab:${it.id}`, labels[i]!, async () => {
            await setTab($, it.id)
            // Only the network is worth the whole window.
            if (seat === 'full' && it.id !== 'gehirn') await $.ui.open(PANEL)
          }, it.id === tab ? { ground: P.accent, ink: P.on, isBold: true } : { ground: P.raised, ink: P.text }))}
        </Box>{button({ Box, Button, Text }, 'einklappen', '»', () => foldPanel($), { ground: P.raised, ink: P.text })}</Box>
        <Text> </Text>
        {tab === 'dateien' ? await drawFiles($, inner) : tab === 'gehirn' ? await drawBrain($, inner) : tab === 'chats' ? await drawChats($, inner) : tab === 'konnektoren' ? await drawConnectors($, inner) : await drawOptions($, inner)}
      </Box>
    )
  })

  on('ui.focus', { component: 'Pane', requestId: PANE }, async ($, e, next) => { await setFocus($, 'Pane', e.element ?? ''); return next(e) })

  // The engine's arrows scroll a pane; here they walk its buttons, and the view follows the one in focus.
  on('ui.key', { component: 'Pane', key: ['up', 'down'] }, ($, e, next) =>
    e.requestId === PANE ? next({ ...e, action: e.key === 'down' ? 'abovePrompt:next' : 'abovePrompt:previous' }) : next(e))

  // 1 to 5 change the tab while the panel has the keys and no field of it is being typed in.
  on('ui.key', { component: 'Pane', key: ['1', '2', '3', '4', '5'] }, async ($, e, next) => {
    const tab = TABS.find(t => t.hotkey === e.key)
    if (e.requestId !== PANE || tab === undefined || focused === 'bild') return next(e)
    await setTab($, tab.id)
    await $.ui.scroll({ in: PANE, to: 'start' }).catch(() => {})
    return {}
  })
}
