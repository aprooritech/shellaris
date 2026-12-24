// The first thing on screen: a greeting on a card, in place of Claude Code's logo.
import type { EngineInterface, RenderElement, RenderInput } from 'claude-code'

import { later, t } from './i18n'
import { area, cardWidth } from './karte'
import { tag } from './pill'
import { P } from './settings'
import { base, cells, cut, ICON } from './ui'

const COLS = 16, ROWS = 7, QUARTERS = ' ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█'
/** A star and a small one beside it: middle and reach of each, in quarters of a cell. */
const STARS = [[12.5, 6.5, 12.5, 6.5], [27.5, 1.5, 3.5, 1.5]] as const

/** The two stars out of quarter blocks, a row at a time; four points each that curve inwards. */
export function star(): string[] {
  const reach = (d: number, r: number) => (Math.max(0, Math.abs(d) - 0.5) / r) ** 0.58
  const isIn = (x: number, y: number) => STARS.some(([cx, cy, rx, ry]) => reach(x - cx, rx) + reach(y - cy, ry) <= 1)
  return Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => QUARTERS[[0, 1, 2, 3].reduce((n, k) => n | (isIn(c * 2 + (k & 1), r * 2 + (k >> 1)) ? 1 << k : 0), 0)]!).join(''))
}

const HINTS = [['F2', later('Bar')], ['F3', later('Files')], ['F5', later('Chats')], ['F6', later('Settings')]] as const

/** A colour between two, `t` from 0 to 1. */
export const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')
export const greeting = (hour: number) => t(hour >= 5 && hour < 11 ? 'Good morning' : hour >= 18 ? 'Good evening' : 'Hello')

export function drawStart($: EngineInterface, e: RenderInput<'Welcome', 'terminal'>): RenderElement {
  const ui = $.ui.resolve(e), { Box, Text } = ui
  const width = cardWidth(e.viewport?.columns ?? 100), isWide = width >= 56, room = width - 4 - (isWide ? COLS + 3 : 0), { model, cwd, agent } = e.props
  const fact = (icon: string, text: string) => <Text wrap="truncate-end" color={P.soft}><Text color={P.accent2}>{icon} </Text>{cut(text, room - 2)}</Text>
  const hint = (key: string, text: string) => <Text>{tag(ui, key, { ground: P.raised, ink: P.accent, isBold: true })}<Text color={P.dim}> {text}   </Text></Text>
  return area(ui, width, P.surface, (
    <Box columnGap={3}>
      {isWide && <Box flexDirection="column" width={COLS} flexShrink={0}>{star().map((row, i) => <Text color={mix(P.accent, P.accent2, i / (ROWS - 1))}>{row}</Text>)}</Box>}
      <Box flexDirection="column" width={room}>
        <Text bold color={P.accent}>{greeting(new Date().getHours())}</Text>
        <Text color={P.text}>{t('What shall we start with?')}</Text>
        <Text> </Text>
        {model !== '' && fact(ICON.modell, model.replace(/ with \w+ effort$/, ''))}
        {cwd !== '' && fact(ICON.ordner, agent ? `${base(cwd)}  ·  ${agent}` : base(cwd))}
        <Text> </Text>
        {e.viewport?.isFullscreen === false
          ? <Text color={P.dim}>{t('Type {0} for buttons you can click and the side panel', '/tui fullscreen')}</Text>
          : <Text wrap="truncate-end">{HINTS.filter((_, i) => HINTS.slice(0, i + 1).reduce((n, [key, text]) => n + key.length + cells(t(text)) + 6, 0) <= room).map(([key, text]) => hint(key, t(text)))}</Text>}
      </Box>
    </Box>
  ), P.accent)
}
