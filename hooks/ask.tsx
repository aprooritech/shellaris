// Claude's questions as cards above the prompt, and a calm headline over the engine's own dialogs.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, On, RenderElement, RenderInput } from 'claude-code'

import type { AskState, Question } from '../types'
import { closeMenu } from './bar'
import { makeRoom } from './panel'
import { t } from './i18n'
import { button } from './pill'
import { P, S } from './settings'
import { setAsking } from './state'
import { cells, describeTool, ICON } from './ui'

const ask = atom({ plugin: 'shellaris', key: 'ask' } as const, null, { shape: 'ask-1' })

/** Nobody touched the cards for this long: the engine's own dialog takes over, which can also reach the person's phone. */
const PATIENCE = 90_000
const CARDS = 'mcp__shellaris__karten'
const CLOSED = 'The person closed the question without answering. Do not ask it again: stop here and wait for their next message.'

/** The questions the cards can show; undefined for any with a part they do not know (previews, number and text fields). */
export function cardsFor(questions: unknown): Question[] | undefined {
  if (!Array.isArray(questions) || questions.length === 0) return undefined
  const known = questions.map((q: Record<string, unknown>) => {
    const options = Array.isArray(q.options) ? (q.options as Record<string, unknown>[]) : []
    const isPlain = typeof q.question === 'string' && (q.kind === undefined || q.kind === 'choice') && options.length > 0 && options.every(o => typeof o.label === 'string' && o.preview === undefined)
    return isPlain ? { question: String(q.question), header: String(q.header ?? ''), multiSelect: q.multiSelect === true, options: options.map(o => ({ label: String(o.label), description: String(o.description ?? '') })) } : undefined
  })
  return known.every(q => q !== undefined) ? known : undefined
}

/** The tool's own answer format: question text to label, several labels joined by a comma. */
export const answersOf = (questions: Question[], chosen: string[][]) => Object.fromEntries(questions.map((q, i) => [q.question, (chosen[i] ?? []).join(', ')]))

/** How many rows a text takes when it wraps at `width`, so all cards can be as tall as the tallest. */
export function rowsOf(text: string, width: number): number {
  let rows = 1, used = 0
  for (const word of text.split(/\s+/)) {
    const n = cells(word)
    if (used > 0 && used + 1 + n > width) { rows++; used = 0 }
    used += (used > 0 ? 1 : 0) + n
    while (used > width) { rows++; used -= width }
  }
  return rows
}

type End = { kind: 'answer'; chosen: string[][] } | { kind: 'closed' } | { kind: 'engine' }
// The one open question: a key hook has 50 ms, so it reads this and not $.state.
let now: { state: NonNullable<AskState>; ended: Promise<void>; end: (e: End) => void; touchedAt: number } | undefined

async function show($: EngineInterface, state: NonNullable<AskState>) {
  if (!now) return
  now.state = state
  now.touchedAt = Date.now()
  await update($, ask, () => state)
}

/** Takes the answer to the question on show and goes on to the next one, or ends. */
async function take($: EngineInterface, labels: string[]) {
  if (!now) return
  const { state } = now
  const chosen = [...state.chosen.slice(0, state.step), labels]
  if (state.step + 1 < state.questions.length) await show($, { ...state, step: state.step + 1, index: 0, chosen: [...chosen, []] })
  else now.end({ kind: 'answer', chosen })
}

async function pick($: EngineInterface, index: number) {
  if (!now) return
  const { state } = now
  const q = state.questions[state.step]!, label = q.options[index]!.label
  if (!q.multiSelect) return take($, [label])
  const mine = state.chosen[state.step] ?? []
  const next = mine.includes(label) ? mine.filter(l => l !== label) : [...mine, label]
  await show($, { ...state, index, chosen: state.chosen.map((c, i) => (i === state.step ? next : c)) })
}

/** Ends the choice among several: what is ticked, in the order offered; with nothing ticked it waits. */
async function confirm($: EngineInterface) {
  if (!now) return
  const { state } = now
  const q = state.questions[state.step]!, mine = state.chosen[state.step] ?? []
  if (mine.length > 0) await take($, q.options.map(o => o.label).filter(l => mine.includes(l)))
}

async function back($: EngineInterface) {
  if (now && now.state.step > 0) await show($, { ...now.state, step: now.state.step - 1, index: 0, chosen: now.state.chosen.map((c, i) => (i === now!.state.step - 1 ? [] : c)) })
}

/** Where the arrows can stand: -1 is "Zurück", then the options, then "Fertig" where several may be chosen. */
export function stops(state: NonNullable<AskState>): number[] {
  const q = state.questions[state.step]!
  return [...(state.step > 0 ? [-1] : []), ...q.options.map((_, i) => i), ...(q.multiSelect ? [q.options.length] : [])]
}

/** Whether the person is here: no phone or app is attached, and the window was not left. */
async function isHere($: EngineInterface): Promise<boolean> {
  const surfaces = await $.session.surfaces()
  const { value: focus } = await $.state.get({ plugin: 'engine', key: 'focus' })
  return surfaces.length === 1 && surfaces[0] === 'terminal' && focus !== 'blurred' && !(await $.session.info()).isScreenReader
}

/**
 * A hook has 10 to 40 seconds of its own time, a person thinks longer. Time inside a call of $ does not count, so the
 * wait is a row of short calls of a tool of our own, each with a fresh clock; no model is ever offered it.
 */
export async function startAsk($: EngineInterface) {
  await $.tool.register({ name: 'karten', description: 'Internal to the shellaris mod: waits a moment for the answer to a question shown as cards.' })
}

// Folded away with [-] the band shows nothing of a card.
let isFolded = false
/** The open question for the band above the prompt; undefined while there is none. */
export async function drawAsk($: EngineInterface, e: RenderInput<'AbovePrompt', 'terminal'>): Promise<RenderElement | undefined> {
  isFolded = e.props.isCollapsed
  const state = await read($, ask)
  if (state === null) return undefined
  const { Box, Button, Text } = $.ui.resolve(e)
  const q = state.questions[state.step]!, mine = state.chosen[state.step] ?? []
  const width = e.props.bodyColumns, count = q.options.length
  const each = Math.min(44, Math.floor((width - (count - 1)) / count))
  const isWide = each >= 24
  const room = Math.max(1, isWide ? e.props.maxRows - 9 : Math.floor((e.props.maxRows - 6 - count) / count))
  const tall = Math.min(room, Math.max(...q.options.map(o => (o.description === '' ? 0 : rowsOf(o.description, each - 5))))) + Math.max(...q.options.map(o => rowsOf(`${ICON.ring} ${o.label}`, each - 5))) + 2
  const pill = (key: string, label: string, isOn: boolean, onPress: () => Promise<void>) => button({ Box, Button, Text }, key, label, onPress, isOn ? { ground: P.accent, ink: P.on, isBold: true } : { ground: P.raised, ink: P.text })
  const mark = (label: string, isOn: boolean) => (q.multiSelect ? (mine.includes(label) ? ICON.aufgabe : ICON.offen) : isOn ? ICON.punkt : ICON.ring)
  return (
    <Box flexDirection="column" width={width} backgroundColor={P.surface}>
      <Box justifyContent="space-between" paddingLeft={1}>
        <Text bold color={P.accent}>{ICON.claude} {t('Claude asks')}{q.header === '' ? '' : ` · ${q.header}`}</Text>
        {state.questions.length > 1 && <Text dimColor>{t('Question {0} of {1}', state.step + 1, state.questions.length)}</Text>}
      </Box>
      <Box paddingLeft={1}><Text bold maxLines={3}>{q.question}</Text></Box>
      <Box flexDirection={isWide ? 'row' : 'column'} gap={isWide ? 1 : 0}>
        {q.options.map((o, i) => {
          const isOn = i === state.index
          const title = <Text bold={isOn} color={isOn ? P.accent : undefined}>{mark(o.label, isOn)} {o.label}</Text>
          const text = o.description !== '' && <Text dimColor={!isOn} maxLines={room}>{o.description}</Text>
          return (
            <Button key={`antwort:${i}`} plain label={o.label} onPress={() => pick($, i)}>
              {isWide
                ? <Box flexDirection="column" width={each - 1} minHeight={tall} borderStyle="round" borderColor={isOn ? P.accent : P.line} paddingX={1}>{title}{text}</Box>
                : <Box flexDirection="column" width={width - 1} paddingLeft={isOn ? 0 : 2}>{isOn ? <Text bold color={P.accent}>❯ {mark(o.label, true)} {o.label}</Text> : title}{text}</Box>}
            </Button>
          )
        })}
      </Box>
      <Box gap={1} paddingLeft={1}>
        {state.step > 0 && pill('zurueck', `‹ ${t('Back')}`, state.index < 0, () => back($))}
        {q.multiSelect && pill('fertig', mine.length > 0 ? `${t('Done')} (${mine.length})` : t('Done'), state.index === count, () => confirm($))}
        <Text dimColor wrap="truncate-end">{q.multiSelect ? t('Arrows · Enter ticks') : t('Arrows · Enter chooses')} · {t('or type your own answer · Esc')}</Text>
      </Box>
    </Box>
  )
}

export function registerAsk(on: On) {
  on('tool.offer', { tool: CARDS }, () => ({ isOffered: false }))
  on('tool.run', { tool: CARDS }, async ($, _e, next) => {
    await Promise.race([now?.ended, $.clock.sleep(next.budget.ms - 4000)])
    return { result: {} }
  })

  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    const questions = cardsFor(e.questions)
    if (questions === undefined || !S.fragen || isFolded || now !== undefined || !(await isHere($))) return next(e)
    let end: End | undefined, wake = () => {}
    const ended = new Promise<void>(resolve => { wake = resolve })
    now = { state: { id: e.tool_use_id, questions, step: 0, index: 0, chosen: [[]] }, ended, touchedAt: Date.now(), end: v => { end ??= v; wake() } }
    next.signal.addEventListener('abort', () => now?.end({ kind: 'closed' }))
    let awaySince = 0, typed = ''
    const watch = $.clock.every(2000, async () => {
      if (!now) return
      // Someone writing an answer of their own is here too.
      const { text } = await $.prompt.read()
      if (text !== typed) { typed = text; now.touchedAt = Date.now() }
      awaySince = (await isHere($)) ? 0 : awaySince || Date.now()
      if ((awaySince > 0 && Date.now() - awaySince > 15_000) || Date.now() - now.touchedAt > PATIENCE) now.end({ kind: 'engine' })
    })
    setAsking(true)
    try {
      await Promise.allSettled([closeMenu($), makeRoom($)])
      await show($, now.state)
      while (end === undefined) await $.tool.call({ tool: CARDS }).catch(() => now?.end({ kind: 'engine' }))
    } finally {
      watch.cancel()
      now = undefined
      setAsking(false)
      await update($, ask, () => null)
    }
    const { kind } = end as End
    if (kind === 'answer') return { result: { questions: e.questions, answers: answersOf(questions, (end as End & { kind: 'answer' }).chosen) } }
    return kind === 'closed' ? { deny: CLOSED } : next(e)
  })

  // The keys go to the cards while the prompt box is empty; a text typed there and sent is an answer of one's own.
  on('ui.key', { component: 'Prompt', key: ['left', 'right', 'up', 'down', 'return', 'escape'] }, async ($, e, next) => {
    if (!now) return next(e)
    const { state } = now
    const { text } = await $.prompt.read()
    if (e.key === 'return' && text.trim() !== '') {
      await $.prompt.fill({ text: '' })
      await take($, [text.trim()])
      return {}
    }
    if (e.key === 'escape') { now.end({ kind: 'closed' }); return {} }
    if (text !== '') return next(e)
    const row = stops(state), at = row.indexOf(state.index), count = state.questions[state.step]!.options.length
    if (e.key !== 'return') await show($, { ...state, index: row[(at + (e.key === 'left' || e.key === 'up' ? row.length - 1 : 1)) % row.length]! })
    else if (state.index < 0) await back($)
    else if (state.index === count) await confirm($)
    else await pick($, state.index)
    return {}
  })

  // The engine's own dialogs keep their keys and answers; they only get a headline.
  on('ui.render', { component: 'AskUserQuestion' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const n = e.props.questions.length
    return <Box flexDirection="column"><Text bold color={P.accent}>{ICON.claude} {n > 1 ? t('Claude has {0} questions for you', n) : t('Claude has a question for you')}</Text>{await next(e)}</Box>
  })
  on('ui.render', { component: 'Ask' }, async ($, e, next) => {
    const { Box, Text } = $.ui.resolve(e)
    const { icon, verb, target } = describeTool(e.props.tool, e.props.input)
    // A command's description is the model's own words, so only the engine's prompt below says what would run.
    const what = /^(Bash|PowerShell)$/.test(e.props.tool) ? t('Run a command') : target === '' ? verb : `${verb}: ${target}`
    return <Box flexDirection="column"><Text bold color="permission">{ICON.warnung} {t('Claude needs your okay')}</Text><Text>  {icon} {what}</Text>{await next(e)}</Box>
  })
}
