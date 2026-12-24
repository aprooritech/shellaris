// Claude at work, as an app shows it: a line of chips down the left, and what came out of each on a card below it.
import type { RenderElement } from 'claude-code'

import { counts } from './activity'
import { diffOf } from './files'
import { many, t } from './i18n'
import { area, edgeLine } from './karte'
import type { Table } from './draw'
import { tag } from './pill'
import { P } from './settings'
import { cells, cut, dauer, ICON } from './ui'

/** Rows of output or changes a card shows; the rest is one key away (ctrl+o). */
const ROWS = 10
type Hunk = Parameters<typeof diffOf>[0][number]

/** The first `max` lines of a patch as hunks that still add up, and how many lines were left out. */
export function firstOf(patch: Hunk[], max: number): { hunks: Hunk[]; rest: number } {
  const hunks: Hunk[] = []
  let room = max
  for (const h of patch) {
    if (room <= 0) break
    const lines = h.lines.slice(0, room)
    room -= lines.length
    hunks.push({ ...h, lines, oldLines: lines.filter(l => /^[ -]/.test(l)).length, newLines: lines.filter(l => /^[ +]/.test(l)).length })
  }
  return { hunks, rest: patch.reduce((n, h) => n + h.lines.length, 0) - hunks.reduce((n, h) => n + h.lines.length, 0) }
}

/** What a program printed, without its colours and with only the last state of a line it kept rewriting. */
export const printed = (text: string) => text.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-?]*[ -/]*[@-~]|\x1b./g, '').replace(/\r+(?=\n|$)/g, '').split('\n').map(l => l.slice(l.lastIndexOf('\r') + 1).replace(/\t/g, '    ').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '')).join('\n').replace(/^\n+|\s+$/g, '')

const more = (n: number) => `… ${many(n, '{0} more line', '{0} more lines')}  ·  ${t('ctrl+o shows all')}`

export type Row = { icon: string; verb: string; target: string; command: string; state: 'run' | 'ok' | 'error' | 'cut' }
export function toolRow(ui: Table, row: Row, width: number, spin: RenderElement | undefined): RenderElement {
  const { Box, Text } = ui
  const [sign, word, color] = row.state === 'error' ? [ICON.fehler, t('Error'), 'error'] : row.state === 'cut' ? [ICON.ring, t('stopped'), 'warning'] : row.state === 'ok' ? [ICON.ok, '', 'success'] : ['', t('running'), P.accent]
  const end = cells(sign) + cells(word) + 4, room = width - cells(row.verb) - 6 - end, main = cut(row.target, row.command === '' ? room : Math.max(12, Math.floor(room * 0.55))), rest = room - cells(main) - 2
  return (
    <Box width={width} marginTop={1} justifyContent="space-between">
      <Text wrap="truncate-end">
        {tag(ui, row.icon, row.state === 'run' ? { ground: P.accent, ink: P.on, isBold: true } : { ground: P.raised, ink: P.accent, isBold: true })}
        <Text bold color={P.text}>  {row.verb}</Text><Text color={P.soft}> {main}</Text>{row.command !== '' && rest > 8 && <Text color={P.dim}>  {cut(row.command, rest)}</Text>}
      </Text>
      <Box flexShrink={0}><Text color={color}>{word}{word !== '' && sign !== '' ? ' ' : ''}{sign}</Text>{row.state === 'run' && <Text> </Text>}{row.state === 'run' && spin}<Text> </Text></Box>
    </Box>
  )
}

/** What hangs below a chip, joined to it by the line of the timeline. */
const hang = (ui: Table, body: RenderElement) => (
  <ui.Box>
    <ui.Text> </ui.Text>{edgeLine(ui, '│', P.line)}<ui.Text>  </ui.Text>
    {body}
  </ui.Box>
)

function output(ui: Table, text: string, width: number, edge?: string): RenderElement {
  const { Box, Text } = ui
  const lines = printed(text).split('\n'), shown = lines.length > ROWS + 1 ? lines.slice(0, ROWS) : lines, rest = lines.length - shown.length
  return area(ui, width, P.surface, <Box flexDirection="column">{shown.map(l => <Text wrap="truncate-end" color={P.soft}>{l || ' '}</Text>)}{rest > 0 && <Text color={P.dim}>{more(rest)}</Text>}</Box>, edge)
}

function changes(ui: Table, name: string, n: { plus: number; minus: number }, body: RenderElement, rest: number, width: number): RenderElement {
  const { Box, Text } = ui
  return area(ui, width, P.surface, (
    <Box flexDirection="column">
      <Box justifyContent="space-between"><Text bold color={P.link}>{cut(name, width - 18)}</Text><Text><Text bold color="success">+{n.plus}</Text> <Text bold color="error">−{n.minus}</Text></Text></Box>
      {body}
      {rest > 0 && <Text color={P.dim}>{more(rest)}</Text>}
    </Box>
  ))
}

/** The card below a chip: undefined when Claude Code's own drawing is the best there is. */
export function toolResult(ui: Table, tool: string, result: unknown, isErrored: boolean, name: string, width: number): RenderElement | undefined {
  const { Box, Code, Text } = ui
  const inner = width - 4, r = (typeof result === 'object' && result !== null ? result : {}) as Record<string, unknown>
  if (isErrored) return typeof result === 'string' && result.trim() !== '' ? hang(ui, output(ui, result.replace(/<\/?(tool_use_error|error)>/g, ''), inner, 'error')) : undefined
  if ((tool === 'Bash' || tool === 'PowerShell') && typeof r.stdout === 'string' && r.isImage !== true && r.backgroundTaskId === undefined) {
    const text = [r.stdout, r.stderr].filter(x => typeof x === 'string' && x.trim() !== '').join('\n')
    return hang(ui, printed(text) === '' ? <Text color={P.dim}>{t('no output')}</Text> : output(ui, text, inner))
  }
  if ((tool === 'Edit' || tool === 'Write') && Array.isArray(r.structuredPatch)) {
    const patch = r.structuredPatch as Hunk[], content = typeof r.content === 'string' ? r.content : undefined, n = counts(patch, content)
    if (patch.length > 0) {
      const { hunks, rest } = firstOf(patch, ROWS * 2)
      return hang(ui, changes(ui, name, n, <Code source={diffOf(hunks)} path={name} format="diff" wrap="truncate-end" />, rest, inner))
    }
    if (r.type !== 'create' || content === undefined || content.trim() === '') return undefined
    const lines = content.replace(/\r/g, '').replace(/\n$/, '').split('\n'), first = lines.slice(0, ROWS)
    return hang(ui, changes(ui, name, n, <Box><Code source={first.join('\n').replace(/[\x00-\x08\x0b-\x1f]/g, '') || ' '} path={name} startLine={1} wrap="truncate-end" /></Box>, lines.length - first.length, inner))
  }
  return undefined
}

/** A task that ended in the background, from the words Claude Code reports it with; undefined for one it says nothing certain about. */
export function ended(text: string, status: string | undefined, ms: number | undefined): Row | undefined {
  const at = ['completed', 'failed', 'killed'].indexOf(status ?? '')
  if (at < 0) return undefined
  const isAgent = /^Agent\b/.test(text), name = /"(.+)"/.exec(text)?.[1] ?? text
  const verb = (isAgent ? [t('Agent done'), t('Agent failed'), t('Agent stopped')] : [t('Background done'), t('Background failed'), t('Background stopped')])[at]!
  return { icon: isAgent ? ICON.gehirn : ICON.befehl, verb, target: name, command: ms === undefined ? '' : t('after {0}', dauer(ms)), state: (['ok', 'error', 'cut'] as const)[at]! }
}

/** What the person answered to Claude's questions; undefined when they answered none. */
export function answered(ui: Table, result: unknown, width: number): RenderElement | undefined {
  const answers = Object.entries((result as { answers?: Record<string, unknown> } | undefined)?.answers ?? {}), { Box, Text } = ui
  if (answers.length === 0) return undefined
  return (
    <Box flexDirection="column">
      {toolRow(ui, { icon: ICON.frage, verb: answers.length === 1 ? t('Your answer') : t('Your answers'), target: '', command: '', state: 'ok' }, width, undefined)}
      {hang(ui, area(ui, width - 4, P.surface, <Box flexDirection="column">{answers.map(([q, a]) => <Text color={P.dim}>{q}  <Text bold color={P.accent}>{Array.isArray(a) ? a.join(', ') : String(a)}</Text></Text>)}</Box>))}
    </Box>
  )
}

/** Anything else keeps Claude Code's own drawing, hung into the line; it must not stand in a box with a width. */
export const other = (ui: Table, own: RenderElement) => hang(ui, <ui.Box flexDirection="column">{own}</ui.Box>)

/** What a run of small calls did, counted by kind: "2 files read · 1 command". */
export function summary(tools: string[]): string {
  const kinds: [RegExp, (n: number) => string][] = [
    [/^(Read|NotebookRead)$/, n => many(n, '{0} file read', '{0} files read')],
    [/^(Grep|Glob|LS)$/, n => many(n, '{0} search', '{0} searches')],
    [/^(Bash|PowerShell)$/, n => many(n, '{0} command', '{0} commands')],
    [/^(Edit|Write|NotebookEdit)$/, n => many(n, '{0} change', '{0} changes')],
    [/^Web/, n => t('{0}× on the web', n)],
  ]
  const count = kinds.map(([re]) => tools.filter(t => re.test(t)).length), left = tools.length - count.reduce((a, b) => a + b, 0)
  return [...kinds.flatMap(([, say], i) => (count[i]! > 0 ? [say(count[i]!)] : [])), ...(left > 0 ? [many(left, '{0} tool', '{0} tools')] : [])].join(' · ')
}
