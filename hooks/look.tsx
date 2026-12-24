// How the conversation looks: bubbles, replies with real tables and drawings, one calm line for each tool.
import type { EngineInterface, On, RenderElement, RenderInput } from 'claude-code'

import { DRAWN, drawing, partsOf } from './draw'
import type { Extra, Table } from './draw'
import { later, t } from './i18n'
import { area, card, cardWidth } from './karte'
import { opens, readWriting } from './live'
import { mend } from './md'
import { miniRoom } from './mini'
import { loadPicture } from './picture'
import { P, S } from './settings'
import { readAgents } from './state'
import { drawTyped, mine, outputCard, overBar, short, TYPED } from './typed'
import { base, cells, cut, dauer, describeTool, ICON, rel, slash } from './ui'
import { answered, ended, other, summary, toolResult, toolRow } from './werk'

const DRAWINGS = `# How replies look in this terminal
The person reads your replies as formatted text, not as raw markdown, so use it: a short heading for each part of a longer reply, lists for steps and points, a table to compare things, **bold** for the words that matter, \`code\` for names and commands. A short answer stays a plain sentence.
These fenced blocks are drawn as graphics. Use one only when it makes the answer easier to grasp, never as decoration, and keep the plain text around it complete.
- \`\`\`bars : one "Label: 42 %" per line, for comparing amounts.
- \`\`\`line : an optional title line, then one "Label: 42" per line in order, for a course over time.
- \`\`\`columns : two to four parts in markdown, separated by a line holding only ---, shown side by side, for comparing options.
- \`\`\`mermaid : "flowchart TD" with short labels, for processes and dependencies.
- A line holding only ![caption](path) shows a local png, jpg, gif or bmp.
Markdown tables, "- [ ]" lists and "> [!NOTE]", "> [!TIP]", "> [!WARNING]" callouts are drawn as well.`

const PICTURE = /\.(png|jpe?g|gif|bmp)$/i

/** A link's path as a file name; a stray % is no reason to fail. */
function decode(path: string): string {
  const bare = path.replace(/^file:\/+/, '').trim()
  try { return decodeURI(bare) } catch { return bare }
}

async function picture($: EngineInterface, e: RenderInput<'AssistantMessage' | 'ToolUse', 'terminal'>, path: string, caption: string, width: number, rows: number): Promise<RenderElement> {
  const { Box, Raster, Text } = $.ui.resolve(e)
  const local = decode(path), full = /^([a-z]:|\/)/i.test(local) ? local : `${slash(await $.session.cwd())}/${local}`
  const found = S.bilder && PICTURE.test(full) ? await loadPicture($, full, Math.min(width - 2, 70), rows) : undefined
  if (!found) return <Text dimColor>▧ {caption || base(full)} <Text color="suggestion">{path}</Text></Text>
  return (
    <Box flexDirection="column" alignItems="flex-start">
      <Box borderStyle="round" borderColor="promptBorder"><Raster key={`bild:${path}`} {...found} /></Box>
      <Text dimColor>▧ {caption || base(full)}</Text>
    </Box>
  )
}

type At<C extends 'AssistantMessage' | 'Spinner'> = RenderInput<C, 'terminal'>
const roomOf = (e: { viewport?: { columns: number } }) => e.viewport?.columns ?? 100
/** What the small network takes of it at the right. */
const cornerOf = ($: EngineInterface, e: { viewport?: { columns: number; rows: number; isFullscreen?: boolean } }) => (e.viewport?.isFullscreen ? miniRoom($, e.viewport.columns, e.viewport.rows) : 0)

export async function drawReply($: EngineInterface, e: At<'AssistantMessage'>): Promise<RenderElement> {
  const { Box, Button, Text } = $.ui.resolve(e)
  const width = cardWidth(roomOf(e)), parts = partsOf(e.props.text)
  const images = new Map<string, RenderElement>()
  for (const b of parts) if (b.kind === 'image') images.set(`${b.alt}\n${b.path}`, await picture($, e, b.path, b.alt, width - 4, 18))
  let n = 0
  const copy = (source: string, word: string) => <Button key={`kopieren:${n++}`} plain dimColor onPress={async p => { const r = await $.ui.copy({ text: source, surface: p.surface }); $.ui.toast(r.isCopied ? t('Copied') : t('Copying did not work')) }}>{word}</Button>
  const extra: Extra = { copy: source => copy(source, '⧉'), image: (alt, path) => images.get(`${alt}\n${path}`) ?? <Text dimColor>▧ {alt || base(path)} <Text color="suggestion">{path}</Text></Text> }
  const isFirst = opens(e.props.text) ?? e.props.isFirstOfReply
  return <Box marginTop={1}>{card($.ui.resolve(e), parts, width, extra, hasHead(isFirst, e.props.text) ? head($.ui.resolve(e), copy(e.props.text, `⧉ ${t('Copy')}`)) : undefined)}</Box>
}

/** The quiet line that opens Claude's card, with what can be done at its right. */
/** Whether a card has a head: the first of a reply, and a long one after it, which is the one worth copying. */
const hasHead = (isFirst: boolean, text: string) => isFirst || text.length > 240
const head = ({ Box, Text }: Table, action: RenderElement) => (
  <Box flexDirection="column"><Box justifyContent="space-between"><Text><Text bold color={P.accent}>{ICON.claude} </Text><Text bold color={P.dim}>Claude</Text></Text>{action}</Box><Text> </Text></Box>
)

/** A card that is still growing has no buttons, and its pictures come when it is whole. */
const none = ({ Text }: Table): Extra => ({ copy: () => <Text> </Text>, image: alt => <Text color={P.dim}>▧ {alt}</Text> })
const MODE: Record<string, string> = { requesting: later('Claude is considering'), thinking: later('Claude is thinking'), responding: later('Claude is writing'), 'tool-input': later('Claude is getting something ready'), 'tool-use': later('Claude is working') }

/** The card Claude is writing right now. */
const growing = (ui: Table, now: string, isFirst: boolean, width: number) => <ui.Box marginTop={1}>{card(ui, partsOf(now), width, none(ui), hasHead(isFirst, now) ? head(ui, <ui.Text color={P.accent}>{ICON.stift} {t('writing')}</ui.Text>) : undefined, true)}</ui.Box>

/** What stands at the end of the chat while a turn runs: the card Claude is writing, and below it the line that says so. */
async function drawAtWork($: EngineInterface, e: At<'Spinner'>): Promise<RenderElement> {
  const ui = $.ui.resolve(e), { Box, Client, Text } = ui
  const { text, isFirst, row } = await readWriting($), main = (await readAgents($))[0], width = cardWidth(roomOf(e))
  // On the main screen whatever is taller than the window flickers, so only the fullscreen layout writes along.
  const now = e.viewport?.isFullscreen === true && row === '' ? mend(text) : ''
  const label = e.props.message?.replace(/[….\s]+$/, '') || (main?.tool !== undefined && main.doing ? main.doing : t(MODE[text !== '' ? 'responding' : e.props.mode] ?? 'Claude is working'))
  return (
    <Box flexDirection="column">
      {now.trim() !== '' && growing(ui, now, isFirst, width)}
      <Box marginTop={1}><Client key="denkt" module="./denkt.tsx" props={{ text: cut(label, width - 26), start: main?.state === 'run' ? main.start : 0, colors: [P.accent, P.accent2, P.glow], dim: P.dim, stop: t('Esc stops'), isStill: !S.bewegung }} width={width} height={1} /></Box>
    </Box>
  )
}

/** Tools whose own row says more than one line could: workflows, tasks, questions, plans. */
const OWN = /^(Workflow|AskUserQuestion|Task\w*|TodoWrite|ExitPlanMode|EnterPlanMode|Artifact\w*|mcp__shellaris__.*)$/

export function registerLook(on: On) {
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (e.surface === 'terminal' && S.antwort !== 'original' && !e.props.isExpanded && e.props.origin.kind === 'task-notification') {
      const row = ended(e.props.text, e.props.task?.status, e.props.task?.durationMs)
      return row === undefined ? next(e) : toolRow($.ui.resolve(e), row, cardWidth(roomOf(e)), undefined)
    }
    if (e.surface !== 'terminal' || S.antwort === 'original' || e.props.isExpanded || (e.props.origin.kind !== 'composer' && e.props.origin.kind !== 'bridge')) return next(e)
    // Claude Code wraps a long paste in tags of its own.
    const ui = $.ui.resolve(e), said = e.props.text.replace(/\n*<\/?pasted_content\b[^>\n]*>\n*/g, '\n').trim(), free = await cornerOf($, e)
    // A command looks from the start as it will below, once it has run.
    const pill = /^\/[\w:-]+(\s|$)/.test(said) ? short(ui, said, roomOf(e) - free) : undefined
    return <ui.Box justifyContent="flex-end" marginTop={1} paddingRight={free + 1}>{pill ?? mine(ui, said, roomOf(e) - free).box}</ui.Box>
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => (e.surface !== 'terminal' || S.antwort === 'original' || e.props.isSummary || e.props.text.trim() === '' ? next(e) : drawReply($, e)))

  // While a reply still streams its fences are asked one by one: a drawing shows as soon as its source is whole.
  on('ui.render', { component: 'CodeBlock', props: { language: DRAWN } }, ($, e, next) => {
    if (e.surface !== 'terminal' || S.antwort === 'original') return next(e)
    const { Text } = $.ui.resolve(e)
    if (!e.props.isClosed) return <Text dimColor>{ICON.stift} {t('drawing …')}</Text>
    return drawing($.ui.resolve(e), e.props.language, e.props.source, Math.min(110, Math.max(20, (e.viewport?.columns ?? 100) - 5))) ?? next(e)
  })

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || S.antwort === 'original' || e.props.isExpanded || OWN.test(e.props.tool)) return next(e)
    const { Box, Client, Text } = $.ui.resolve(e)
    const input = (typeof e.props.input === 'object' && e.props.input !== null ? e.props.input : {}) as Record<string, unknown>
    const { icon, verb, target } = describeTool(e.props.tool, input), room = Math.max(20, (e.viewport?.columns ?? 100) - 4)
    const path = [input.file_path, input.notebook_path, input.path].find(x => typeof x === 'string') as string | undefined
    const what = path !== undefined && e.props.tool !== 'Grep' && e.props.tool !== 'Glob' ? rel(await $.session.cwd(), path) : target
    // A command always shows itself: its description is only the model's word for it.
    const command = typeof input.command === 'string' && input.command.trim() !== target ? input.command.replace(/\s+/g, ' ').trim() : ''
    const isPicture = e.props.tool === 'Read' && !e.props.isRunning && !e.props.isErrored && path !== undefined && PICTURE.test(path)
    const width = cardWidth(roomOf(e)), state = e.props.isRunning || (e.props.output === undefined && !e.props.isErrored && !e.props.isInterrupted) ? 'run' : e.props.isInterrupted ? 'cut' : e.props.isErrored ? 'error' : 'ok'
    return <Box flexDirection="column">{toolRow($.ui.resolve(e), { icon, verb, target: what, command, state }, width, S.bewegung ? <Client key="dreht" module="./spin.tsx" props={{ color: P.accent }} width={1} height={1} /> : <Text color={P.accent}>{ICON.laeuft}</Text>)}{isPicture && <Box paddingLeft={4}>{await picture($, e, path, '', Math.min(50, width - 4), 12)}</Box>}</Box>
  })

  on('ui.render', { component: 'ToolResult' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || S.antwort === 'original' || e.props.isExpanded) return next(e)
    if (e.props.tool === 'AskUserQuestion') {
      const ui = $.ui.resolve(e), width = cardWidth(roomOf(e))
      // Refused, the output is what the mod told Claude, not the person.
      return answered(ui, e.props.output, width) ?? (e.props.isErrored ? toolRow(ui, { icon: ICON.frage, verb: t('Question closed'), target: '', command: '', state: 'cut' }, width, undefined) : next(e))
    }
    // The chip above says it all; its end gets a row of its own.
    if (e.props.tool === 'Agent' && (e.props.output as { status?: unknown } | undefined)?.status === 'async_launched') return $.ui.resolve(e).Box({})
    if (OWN.test(e.props.tool)) return next(e)
    const ui = $.ui.resolve(e), width = cardWidth(roomOf(e)), out = e.props.output as { filePath?: unknown } | undefined
    const name = typeof out?.filePath === 'string' ? rel(await $.session.cwd(), out.filePath) : ''
    return toolResult(ui, e.props.tool, e.props.output, e.props.isErrored, name, width) ?? other(ui, await next(e))
  })

  on('ui.render', { component: 'ToolGroup' }, ($, e, next) => {
    if (e.surface !== 'terminal' || S.antwort === 'original' || e.props.isExpanded) return next(e)
    const { Box, Client, Text } = $.ui.resolve(e), { calls, isActive } = e.props, last = calls.at(-1), now = last && describeTool(last.tool, last.input)
    const isRunning = isActive && calls.some(c => c.isRunning || c.output === undefined), bad = calls.filter(c => c.isErrored).length
    const state = isRunning ? 'run' : bad > 0 ? 'error' : calls.some(c => c.isInterrupted) ? 'cut' : 'ok'
    const ui = $.ui.resolve(e), width = cardWidth(roomOf(e)), row = toolRow(ui, { icon: now?.icon ?? '◇', verb: summary(calls.map(c => c.tool)), target: '', command: [...new Set(calls.map(c => describeTool(c.tool, c.input).target).filter(Boolean))].join(', '), state }, width, S.bewegung ? <Client key="dreht" module="./spin.tsx" props={{ color: P.accent }} width={1} height={1} /> : <Text color={P.accent}>{ICON.laeuft}</Text>)
    // What went wrong always shows, and once the run is over what its last command printed.
    const shell = !isActive && last !== undefined && /^(Bash|PowerShell)$/.test(last.tool) && !last.isErrored ? toolResult(ui, last.tool, last.output, false, '', width) : undefined
    return <Box flexDirection="column">{row}{calls.filter(c => c.isErrored).slice(0, 3).map(c => toolResult(ui, c.tool, c.output, true, '', width))}{bad > 3 && <Text color={P.dim}>{'    '}… {t('{0} more errors', bad - 3)}  ·  {t('ctrl+o shows all')}</Text>}{shell}</Box>
  })

  on('ui.render', { component: 'Placeholder' }, ($, e, next) => (e.surface === 'terminal' ? next({ ...e, props: { ...e.props, text: t('Just write what you would like') } }) : next(e)))

  on('ui.render', { component: 'Placed' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.plugin !== 'shellaris') return next(e)
    const ui = $.ui.resolve(e)
    if (e.props.id.startsWith(TYPED)) return S.antwort === 'original' || !e.viewport?.isFullscreen ? ui.Box({}) : drawTyped($, ui, e.props.id, roomOf(e), await cornerOf($, e))
    const { text, isFirst, row } = await readWriting($), now = row === e.props.id && e.viewport?.isFullscreen === true ? mend(text) : ''
    return now.trim() === '' ? ui.Box({}) : growing(ui, now, isFirst, cardWidth(roomOf(e)))
  })

  on('ui.render', { component: 'Spinner' }, ($, e, next) => (e.surface !== 'terminal' || S.antwort === 'original' ? next(e) : drawAtWork($, e)))

  on('ui.render', { component: 'TurnDuration' }, ($, e, next) => {
    if (e.surface !== 'terminal' || S.antwort === 'original' || e.props.isExpanded) return next(e)
    const { agents = [], workflows = 0 } = e.props.waitingFor ?? {}, n = agents.length + workflows
    const { Box, Text } = $.ui.resolve(e), text = n > 0 ? ` ${ICON.laeuft} ${n === 1 ? t('waits for an agent') : t('waits for {0} agents', n)} ` : ` ${ICON.ok} ${t('done after {0}', dauer(e.props.durationMs))} `, side = Math.floor((cardWidth(roomOf(e)) - cells(text)) / 2)
    return <Box marginTop={1}><Text color={P.line}>{'─'.repeat(side)}<Text color={P.dim}>{text}</Text>{'─'.repeat(side)}</Text></Box>
  })

  on('ui.render', { component: 'CommandOutput' }, async ($, e, next) => {
    const { command, args, text, isErrored } = e.props
    if (e.surface !== 'terminal' || S.antwort === 'original') return next(e)
    const ui = $.ui.resolve(e), columns = roomOf(e), typed = `/${command} ${args}`.trim()
    // Output with colours or columns of its own (/context) is Claude Code's to draw, and cannot stand on a filled area.
    const own = text.trim() === '' || /\x1b| {3,}\S/.test(text) ? await next(e) : outputCard(ui, typed, text.replace(/^\n+|\s+$/g, ''), isErrored, columns)
    return (e.viewport?.isFullscreen ? overBar(ui, typed, columns, await cornerOf($, e), 0, own) : undefined) ?? <ui.Box marginTop={1}>{own}</ui.Box>
  })

  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    return S.antwort === 'original' || !e.surfaces.includes('terminal') || e.traits.includes('bare') || e.traits.includes('analysis') ? r : { sections: [...r.sections, { id: 'shellaris:drawings', text: DRAWINGS, scope: 'session' as const }] }
  })
}
