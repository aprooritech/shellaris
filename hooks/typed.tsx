// What the person typed as a command. Claude Code writes it as a grey bar over the whole width, which hides whatever moves behind the
// chat, and asks no hook for it. But a row below may paint over what stands above it: so the bar goes and the command becomes a small pill
// at the right, like all the person says.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, On, RenderElement } from 'claude-code'

import type { Table } from './draw'
import { area, bubble, cardWidth } from './karte'
import { wrap } from './md'
import { tag } from './pill'
import { P, S } from './settings'
import { cells } from './ui'

/** What the person said, as their bubble, and how many rows it takes. */
export function mine(ui: Table, text: string, room: number): { box: RenderElement; high: number } {
  const said = text.split('\n'), width = Math.min(Math.max(...said.map(cells)) + 4, Math.max(24, Math.floor(room * 0.7)))
  const lines = said.flatMap(l => wrap([{ text: l.replace(/\t/g, '    ').replace(/^ +| {2,}/g, m => '\ue000'.repeat(m.length)) }], width - 4)).map(l => l.map(s => s.text).join('').replaceAll('\ue000', ' '))
  return { box: bubble(ui, width, lines), high: lines.length + 2 }
}

/** A command of a few words, as a pill; nothing for what is longer. */
export const short = (ui: Table, text: string, room: number) =>
  text.includes('\n') || cells(text) + 4 > room * 0.7 ? undefined : tag(ui, text, S.antwort === 'schlicht' ? { ground: P.raised, ink: P.text } : { ground: P.accent, ink: P.on })

/** How many rows Claude Code gives a text at this width: it breaks at blanks (measured). A word longer than a row it cuts in a way of its own, and tabs or control characters are not counted here. */
export function rowsIn(text: string, width: number): number | undefined {
  if (/[^\S \n]|[\x00-\x09\x0b-\x1f]/.test(text)) return undefined
  let rows = 0
  for (const line of text.split('\n')) {
    let used = 0
    rows++
    for (const [, gap, word] of line.matchAll(/( *)([^ ]+)/g)) {
      const size = cells(word!), next = used + gap!.length + size
      if (size > width) return undefined
      if (used > 0 && next > width) { rows++; used = size } else used = next
    }
  }
  return rows
}

/**
 * Paints over the bar of a command from a row that stands right below it, or `under` rows further down where something is between. Nothing where
 * it cannot be told which rows the bar takes: then it stays. `after` is what the row shows itself; with it, what is between goes as well.
 */
export function overBar(ui: Table, text: string, columns: number, free: number, under = 0, after?: RenderElement): RenderElement | undefined {
  const { Box, Text } = ui, bar = rowsIn(`❯ ${text}`, columns - 1), pill = short(ui, text, columns - free)
  if (bar === undefined || ((bar > 1 || pill === undefined) && under > 0)) return undefined
  const high = bar + (after === undefined ? 0 : under)
  const clear = <Box position="absolute" top={-under - bar} left={0} width={columns}><Text>{Array.from({ length: high }, () => ' '.repeat(columns)).join('\n')}</Text></Box>
  // A row that holds nothing at all the engine leaves out, and its paint with it.
  if (bar === 1 && pill !== undefined) return <Box flexDirection="column" width={columns}>{clear}<Box position="absolute" top={-under - 1} right={free + 1}>{pill}</Box>{after === undefined ? <Text> </Text> : <Box marginTop={under > 0 ? 0 : 1}>{after}</Box>}</Box>
  // A bubble starts where the bar did, a blank row below what was said before, as every bubble does.
  const said = mine(ui, text, columns - free)
  return <Box flexDirection="column" width={columns}>{clear}<Box position="absolute" top={-bar} right={free + 1}>{said.box}</Box><Box height={said.high - bar} />{after !== undefined && <Box marginTop={1}>{after}</Box>}</Box>
}

/** Rows of output Claude Code shows whole for certain (seen); what is longer it may shorten. */
const MOST = 40
/** Before the id of a row of the mod's own below a bar that no hook is asked about. */
export const TYPED = 'getippt-'
/** What was typed above such a row, and what stands between: output of a command (`isCard`) or of the shell, and a line for each of `extra`. */
type Below = { text: string; under: string; extra: number; isCard: boolean }
const typed = atom({ plugin: 'shellaris', key: 'typed' } as const, {}, { shape: 'typed-2' })
async function place($: EngineInterface, below: Below) {
  const id = `${TYPED}${Date.now().toString(36)}`
  await update($, typed, all => Object.fromEntries([...Object.entries(all), [id, below]].slice(-80)))
  await $.ui.place({ id })
}
/** Draws one of those rows. */
export async function drawTyped($: EngineInterface, ui: Table, id: string, columns: number, free: number): Promise<RenderElement> {
  const row = (await read($, typed))[id]
  if (row === undefined) return ui.Box({})
  // The output hangs on a sign five cells wide.
  const out = row.under === '' ? 0 : rowsIn(row.under, columns - 5), under = (out ?? MOST) + row.extra
  if (out === undefined || under >= MOST) return ui.Box({})
  return overBar(ui, row.text, columns, free, under, row.isCard && row.extra === 0 ? outputCard(ui, row.text, row.under, false, columns) : undefined) ?? ui.Box({})
}

/** What a command printed, on a card of its own. */
export const outputCard = (ui: Table, text: string, out: string, isErrored: boolean, columns: number) =>
  area(ui, cardWidth(columns), P.surface, <ui.Box flexDirection="column"><ui.Text bold color={isErrored ? 'error' : P.dim}>{text.split(' ')[0]}</ui.Text><ui.Text color={P.soft}>{out}</ui.Text></ui.Box>, isErrored ? 'error' : P.line)

const inTag = (text: string, name: string) => new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(text)?.[1]
/** What was typed, as a row of the chat keeps it: a command, or a line for the shell. */
export function typedIn(text: string): string | undefined {
  const name = inTag(text, 'command-name')?.trim(), shell = inTag(text, 'bash-input')?.trim()
  if (name !== undefined) return `${name.startsWith('/') ? '' : '/'}${name} ${inTag(text, 'command-args')?.trim() ?? ''}`.trim()
  return shell === undefined ? undefined : `! ${shell}`
}
/** The output such a row keeps, as it shows on screen; nothing where that cannot be told for certain: what failed is shown with lines of Claude Code's own, and JSON is laid out anew. */
export function outputIn(text: string): string | undefined {
  const line = inTag(text, 'local-command-stdout')
  // A command's own words are one line in markdown; a program's stand as they are.
  const out = line !== undefined ? (line.includes('\n') ? undefined : line.replace(/\x1b\[[0-9;]*m|`/g, '')) : inTag(text, 'bash-stderr') ? undefined : inTag(text, 'bash-stdout')?.trimEnd()
  return out === undefined || !/^\S/.test(out) || (line === undefined && /^\s*[[{]/m.test(out)) ? undefined : out
}

/** What Claude Code adds to a chat beside the conversation: a line for each of these, nothing for those (seen). Of any other it is not known. */
const LINE = new Set(['file', 'compact_file_reference', 'invoked_skills'])
const SILENT = new Set(['environment', 'model', 'deferred_tools_delta', 'agent_listing_delta', 'skill_listing', 'command_permissions', 'session_context', 'date', 'date_change', 'tool_offer_record', 'remote_session_change', 'prompt_snapshot', 'total_tokens_reminder', 'hook_additional_context', 'hook_success', 'mcp_instructions_delta', 'output_style', 'todo_reminder', 'task_reminder'])

export type Added = { door: string; type: string; name?: string; isMeta?: boolean; text: () => string }
/** Follows the rows of a chat as they come in and tells what stands above the end of it: only right below a bar may one be painted over. */
export function follower() {
  let said = '', at = -1, rows = 0, extra = 0
  return {
    /** How much came in by now: rows, and single lines after the last of them. */
    now: () => ({ rows, extra }),
    /** What was typed last and the lines below it, while there is nothing else. */
    last: () => (at === rows ? { text: said, extra } : undefined),
    /** The next row; when it is the output of what was typed right before, what may be placed below it. */
    add({ door, type, name = '', isMeta, text }: Added): Below | undefined {
      if (isMeta) return undefined
      if (type === 'attachment') { if (LINE.has(name)) extra++; else if (!SILENT.has(name)) rows++; return undefined }
      rows++
      const isRight = at === rows - 1 && extra === 0, own = (door === 'command' || door === 'compaction' || door === 'prompt') && type === 'user' ? text() : '', what = typedIn(own)
      extra = 0
      if (what !== undefined) { said = what; at = rows; return undefined }
      const out = isRight ? outputIn(own) : undefined
      return out === undefined ? undefined : { text: said, under: out, extra: 0, isCard: !said.startsWith('! ') }
    },
  }
}
const chat = follower()

/** With the text a turn starts with: a skill prints nothing, so its bar is the last there is but for the files it was given. */
export async function placeSkill($: EngineInterface, text: string) {
  const last = chat.last()
  if (S.antwort !== 'original' && last !== undefined && typedIn(text) === last.text) await place($, { text: last.text, under: '', extra: last.extra, isCard: false })
}

export function registerTyped(on: On) {
  on('session.append', async ($, e, next) => {
    const { type, name, isMeta, content } = e.message, r = await next(e)
    // An agent's rows stand in its own chat.
    if (e.agentId !== undefined) return r
    const below = chat.add({ door: e.door, type, ...(name === undefined ? {} : { name }), ...(isMeta ? { isMeta } : {}), text: () => content.map(c => ('text' in c && typeof c.text === 'string' ? c.text : '')).join('') })
    if (below === undefined || S.antwort === 'original') return r
    if (e.door !== 'compaction') { await place($, below).catch(() => {}); return r }
    // A compaction lays the whole chat out anew a moment later, with a line for each file and skill it kept.
    const { rows } = chat.now()
    $.clock.after(400, () => { const now = chat.now(); if (now.rows === rows) void place($, { ...below, extra: now.extra }).catch(() => {}) })
    return r
  })
}
