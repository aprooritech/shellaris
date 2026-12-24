// Small filled labels with round ends. The half circles are Powerline signs: Windows Terminal draws them itself, whatever the font.
import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, RenderElement } from 'claude-code'

import { P, S } from './settings'

type Ui = Pick<Elements['terminal'], 'Box' | 'Button' | 'Text'>
type Look = { ground: string; ink: string; isBold?: boolean; isHere?: boolean }
export const LEFT = '\ue0b6', RIGHT = '\ue0b4'
const focus = atom({ plugin: 'shellaris', key: 'fokus' } as const, '', { shape: 'fokus-1' })

/** A label, as wide as its text and two cells. */
export function tag({ Text }: Pick<Ui, 'Text'>, label: RenderElement | string, { ground, ink, isBold = false, isHere = false }: Look): RenderElement {
  if (!S.rund) return <Text bold={isBold} underline={isHere} backgroundColor={ground} color={ink}> {label} </Text>
  return <Text><Text color={ground}>{LEFT}</Text><Text bold={isBold} underline={isHere} backgroundColor={ground} color={ink}>{label}</Text><Text color={ground}>{RIGHT}</Text></Text>
}

const drawn = new Set<string>()
type Site = 'Pane' | 'AbovePrompt'
/** The button of the panel or the band that has the keys. Rows of lists are marked by the terminal; a pill marks itself, so its site draws again. */
export let focused = ''
let site: Site = 'Pane'
export async function setFocus($: EngineInterface, where: Site, key: string) {
  const isPill = drawn.has(key) || drawn.has(focused)
  focused = key
  site = where
  if (isPill) await update($, focus, () => key)
}
/** For a site that is closed or drawn without the keys, which nobody is told: its mark must not stay behind. */
export function dropFocus(where: Site) { if (site === where) focused = '' }
export function readFocus($: EngineInterface) { return read($, focus) }

/**
 * The same as a button; without a `ground` it is plain text until the mouse is over it. All of it reacts as one, ends included:
 * the terminal only swaps the colours of what it takes for the button itself, so that is switched off (see `calm`).
 */
export function button(ui: Ui, key: string, label: string, onPress: () => unknown, look: Omit<Look, 'ground'> & { ground?: string }): RenderElement {
  const { Box, Button, Text } = ui, isHere = focused === key, light = { backgroundColor: look.ink, color: look.ground ?? P.on }
  const ground = isHere && look.ground === P.raised ? P.line : look.ground
  const words = <Text bold={look.isBold ?? false} underline={isHere} color={look.ink} hover={light} {...(ground === undefined ? {} : { backgroundColor: ground })}>{label}</Text>
  const end = (sign: string) => (!S.rund ? <Text hover={light} {...(ground === undefined ? {} : { backgroundColor: ground })}> </Text> : ground === undefined ? <Text> </Text> : <Text color={ground} hover={{ color: look.ink }}>{sign}</Text>)
  // Plain text turns into a pill only under the mouse: one that lies on top, and is the button then, for what lies on top takes the click.
  const lit = <Box position="absolute" top={0} left={0} display="none" hover={{ display: 'flex' }}><Button key={`${key}:hell`} plain label={label} onPress={async () => { await onPress() }}><Box>{tag(ui, label, { ground: look.ink, ink: P.on, isBold: look.isBold ?? false })}</Box></Button></Box>
  return calm(ui, key, label, onPress, <Text>{end(LEFT)}{words}{end(RIGHT)}</Text>, S.rund && ground === undefined ? [lit] : [])
}

/** Stands in a label for a gauge, a cell for each sign, so that labels can be measured as text. */
export const GAUGE = '\ue001'.repeat(7)

/** A small round bar, filled from the left to an eighth of a cell; it warns by colour when little is left. */
export function gauge({ Text }: Pick<Ui, 'Text'>, percent: number, ink: string, track: string): RenderElement {
  const size = GAUGE.length, full = (Math.max(0, Math.min(100, percent)) / 100) * size, color = percent >= 95 ? 'error' : percent >= 80 ? 'warning' : ink
  const cell = (i: number) => ' ▏▎▍▌▋▊▉█'[Math.round(Math.max(0, Math.min(1, full - i)) * 8)]!
  const middle = <Text color={color} backgroundColor={track}>{Array.from({ length: S.rund ? size - 2 : size }, (_, i) => cell(S.rund ? i + 1 : i)).join('')}</Text>
  return S.rund ? <Text><Text color={full > 0 ? color : track}>{LEFT}</Text>{middle}<Text color={full > size - 0.5 ? color : track}>{RIGHT}</Text></Text> : middle
}

/**
 * A button that looks the same under the mouse. The terminal swaps the colours of a button there, but one that holds a Box only
 * gets a thin bar in a column of its own at the left: that column takes the place of the gap before it, and the bar is covered.
 * `edge` stands there where no gap is: between two parts of one pill.
 */
export function calm({ Box, Button, Text }: Ui, key: string, label: string, onPress: () => unknown, look: RenderElement, over: RenderElement[] = [], edge?: RenderElement): RenderElement {
  drawn.add(key)
  return (
    <Box marginLeft={edge ? 0 : -1} flexShrink={0}>
      <Box key={`rund:${key}`} flexShrink={0}>
        <Button key={key} plain label={label} onPress={async () => { await onPress() }}><Box>{look}</Box></Button>
        {over}
      </Box>
      <Box position="absolute" top={0} left={0} width={1}>{edge ?? <Text> </Text>}</Box>
    </Box>
  )
}
