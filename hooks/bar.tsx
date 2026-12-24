// The band above the prompt: buttons for what one does, chips for where one is, and the menus they open.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, On, RenderElement, RenderInput } from 'claude-code'

import type { Act, BarState, Git, Item, Menu, Usage } from '../types'
import { reset } from './activity'
import { openChat } from './chats'
import { decimal, later, many, t } from './i18n'
import { makeRoom, TABS, togglePanel } from './panel'
import { button, calm, focused, GAUGE, gauge, LEFT, RIGHT, tag } from './pill'
import { claudeHome, P, S } from './settings'
import { bumpRev, isAsking, readAgents, readEffort, readRev, setEffort } from './state'
import { base, cells, cut, dauer, fit, ICON, kilo, moon, pad, slash } from './ui'

const NONE: Usage = { percent: 0, tokens: 0, window: 0, limits: [], usd: 0 }
const EMPTY: BarState = { menu: null, index: 0, items: [], model: '', folder: '', git: null, usage: NONE, isUltra: false, isVoice: false, isCall: false }
const state = atom({ plugin: 'shellaris', key: 'bar' } as const, EMPTY, { shape: 'bar-3' })

// A key hook has 50 ms, so it reads this copy; the drawing reads the state.
let bar = EMPTY, isFolded = false
async function set($: EngineInterface, patch: Partial<BarState>) {
  bar = { ...bar, ...patch }
  await update($, state, () => bar)
}

// ---- pure helpers

const FAMILY: Record<string, { name: string; note: string }> = {
  default: { name: later('Recommended'), note: later('what Claude suggests for your plan') },
  opus: { name: 'Opus', note: later('for hard tasks and every day') },
  sonnet: { name: 'Sonnet', note: later('economical, for simpler tasks') },
  haiku: { name: 'Haiku', note: later('the fastest, for short questions') },
  fable: { name: 'Fable', note: later('for the toughest problems') },
  opusplan: { name: later('Opus plans'), note: later('Opus thinks ahead, Sonnet does it') },
}
const EFFORT: Record<string, { name: string; note: string; full: number }> = {
  low: { name: later('low'), note: later('fast and economical'), full: 0 },
  medium: { name: later('medium'), note: later('balanced'), full: 25 },
  high: { name: later('high'), note: later('thorough'), full: 50 },
  xhigh: { name: later('very high'), note: later('very thorough'), full: 75 },
  max: { name: later('maximum'), note: later('as thorough as possible, takes longer'), full: 100 },
}

/** "claude-opus-5-6" as "Opus 5.6"; an id of another make stays as it is. */
export function modelName(id: string): string {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?(?:\[.*\])?$/.exec(id)
  return m ? `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : id
}

/** `git status --porcelain=v2 --branch` in numbers. */
export function gitFrom(out: string): Omit<Git, 'remote'> {
  const lines = out.split('\n').filter(Boolean)
  const head = lines.find(l => l.startsWith('# branch.head '))?.slice(14).trim() ?? ''
  const ab = /^# branch\.ab \+(\d+) -(\d+)/m.exec(out)
  return { branch: head === '(detached)' ? t('no branch') : head, changed: lines.filter(l => !l.startsWith('#')).length, ahead: Number(ab?.[1] ?? 0), behind: Number(ab?.[2] ?? 0) }
}

/** Host and path of a remote; what may be a password in front of the host is dropped. */
export const remoteName = (url: string) => url.trim().replace(/^[a-z+]+:\/\//i, '').replace(/^[^@/]*@/, '').replace(/:(?!\/)/, '/').replace(/\.git$/, '')

/** The folders of the last prompts, newest first. */
export function recentFrom(jsonl: string, here: string): string[] {
  const found: string[] = []
  for (const line of jsonl.split('\n').reverse()) {
    try {
      const p = (JSON.parse(line) as { project?: unknown }).project
      if (typeof p === 'string' && p !== '' && !found.some(f => slash(f).toLowerCase() === slash(p).toLowerCase()) && slash(p).toLowerCase() !== slash(here).toLowerCase()) found.push(p)
    } catch {
      // The first line of a tail is usually cut in half.
    }
  }
  return found
}

/** How many of `width` cells a share from 0 to 100 fills; anything above nothing shows. */
export const filled = (percent: number, width: number) => Math.max(percent > 0 ? 1 : 0, Math.round((Math.min(100, percent) / 100) * width))

// ---- what is going on

function usageFrom(u: { context: { percent?: number; tokens?: number; window: number }; rateLimits: readonly { kind: string; percentUsed?: number; resetsAt?: string }[]; cost?: { usd: number } }): Usage {
  const name: Record<string, string> = { five_hour: later('5 hours'), seven_day: later('Week') }
  return {
    percent: u.context.percent ?? 0, tokens: u.context.tokens ?? 0, window: u.context.window, usd: u.cost?.usd ?? 0,
    limits: u.rateLimits.filter(l => name[l.kind] !== undefined).map(l => ({ name: name[l.kind]!, percent: l.percentUsed ?? 0, resetsAt: Date.parse(l.resetsAt ?? '') || 0 })),
  }
}

/** The limit worth showing: the five hours, or another one that is nearer its end. A window that is over counts as empty. */
export function tightest(limits: Usage['limits'], now: number): number | undefined {
  const all = limits.map(l => ({ ...l, percent: l.resetsAt > 0 && l.resetsAt <= now ? 0 : l.percent })), first = all.find(l => l.name === '5 hours') ?? all[0]
  return first && Math.max(first.percent, ...all.filter(l => l.percent >= 80).map(l => l.percent))
}

/** What versions before the languages called the limits they kept. */
const OLD: Record<string, string> = { '5 Stunden': '5 hours', Woche: 'Week' }
/** The numbers as they come in. The limits are known only after a chat's first answer, so the last ones heard stay until then. */
async function measured($: EngineInterface, u: Parameters<typeof usageFrom>[0]) {
  const usage = usageFrom(u)
  if (usage.limits.length > 0) await $.store.set('limits', usage.limits)
  else { const kept = await $.store.get('limits').catch(() => undefined); usage.limits = Array.isArray(kept) ? (kept as Usage['limits']).map(l => ({ ...l, name: OLD[l.name] ?? l.name })) : [] }
  return usage
}

let isLooking = false, isStale = false, seenRev = -1
/** Model, folder and git as they stand now; one look at a time, and once more when something changed meanwhile. */
async function look($: EngineInterface): Promise<void> {
  if (isLooking) { isStale = true; return }
  isLooking = true
  isStale = false
  try {
    const cwd = await $.session.cwd(), model = await $.session.model()
    const run = (args: string[]) => $.process.run(['git', ...args], { cwd, timeoutMs: 8000, env: { LC_ALL: 'C' } })
    const status = await run(['status', '--porcelain=v2', '--branch']).catch(x => String((x as Error).message))
    let git: BarState['git'] = typeof status !== 'string' ? (/not a git repository/.test(status.stderr) ? null : 'stumm') : /ENOENT|not found/.test(status) ? 'fehlt' : /time/i.test(status) ? 'stumm' : 'gesperrt'
    if (typeof status !== 'string' && status.exitCode === 0) {
      const origin = await run(['remote', 'get-url', 'origin']).catch(() => undefined)
      git = { ...gitFrom(status.stdout), remote: origin?.exitCode === 0 ? remoteName(origin.stdout) : '' }
    }
    await set($, { model, folder: cwd, git })
  } finally {
    isLooking = false
  }
  if (isStale) await look($)
}

/** What Claude's apps list as older models, in their order. */
const OLDER = ['opus-5-5', 'sonnet-5-5', 'fable-5-1', 'haiku-4-5', 'sonnet-5', 'opus-5', 'fable-5', 'opus-4-8', 'opus-4-7', 'opus-4-6'].map(id => `claude-${id}`)
const isOlder = () => OLDER.some(id => modelName(id) === modelName(bar.model))
function olderItems(): Item[] {
  const back: Item = { id: 'neuere', icon: '‹', name: t('Back'), note: t('to the newest'), isNow: false, act: { kind: 'modelle', isOlder: false } }
  return [back, ...OLDER.map((id): Item => {
    const isNow = modelName(id) === modelName(bar.model)
    return { id, icon: isNow ? '◆' : '◇', name: modelName(id), note: id.includes('fable') ? t('needs usage credits') : '', isNow, act: { kind: 'command', command: 'model', args: id } }
  })]
}

async function modelItems($: EngineInterface): Promise<Item[]> {
  const row = (await $.config.list()).find(r => r.key === 'model')
  // The long-context twins and "best" only repeat the names below them.
  const options = (row?.options ?? Object.keys(FAMILY)).filter(o => !/\[1m\]$|^best$/.test(o))
  const older: Item = { id: 'aeltere', icon: ICON.zu, name: t('Older models'), note: isOlder() ? t('now {0}', modelName(bar.model)) : t('such as Opus 5.5 or Sonnet 5'), isNow: false, act: { kind: 'modelle', isOlder: true } }
  return [...options.map((o): Item => {
    const isNow = o !== 'default' && o !== 'opusplan' && !isOlder() && bar.model.includes(o)
    return { id: o, icon: isNow ? '◆' : '◇', name: isNow ? modelName(bar.model) : FAMILY[o] ? t(FAMILY[o].name) : modelName(o), note: t(FAMILY[o]?.note ?? ''), isNow, act: { kind: 'command', command: 'model', args: o } }
  }), older]
}

async function gitItems($: EngineInterface): Promise<Item[]> {
  if (typeof bar.git === 'string') return []
  if (bar.git === null) return [{ id: 'init', icon: ICON.neu, name: t('Set up Git here'), note: t('remembers every change from now on'), isNow: false, act: { kind: 'git', args: ['init'] } }]
  const { branch } = bar.git
  const refs = await $.process.run(['git', 'for-each-ref', '--sort=-committerdate', '--count=12', '--format=%(refname:short)%09%(committerdate:relative)', 'refs/heads'], { cwd: bar.folder, timeoutMs: 8000 }).catch(() => undefined)
  return (refs?.stdout ?? '').split('\n').filter(Boolean).map(l => {
    const [name = '', when = ''] = l.trim().split('\t')
    return { id: name, icon: ICON.git, name, note: when, isNow: name === branch, act: { kind: 'git', args: ['switch', name] } }
  })
}

const SKIP = /^(\.|\$|node_modules$|__pycache__$|dist$|build$)/
async function folderItems($: EngineInterface): Promise<Item[]> {
  const cwd = bar.folder, up = cwd.replace(/[\\/]+$/, '').replace(/[^\\/]+$/, ''), sep = cwd.includes('\\') ? '\\' : '/'
  const go = (id: string, icon: string, name: string, note: string): Item => ({ id, icon, name, note, isNow: false, act: { kind: 'command', command: 'cd', args: id } })
  const below = (await $.fs.list(cwd).catch(() => [])).filter(f => f.kind === 'dir' && !SKIP.test(f.name)).slice(0, 12)
  const home = await claudeHome($)
  const file = `${slash(home)}/history.jsonl`, size = (await $.fs.stat(file).catch(() => undefined))?.size ?? 0
  const recent = size === 0 ? [] : recentFrom(await $.fs.read(file, { offset: Math.max(0, size - 200_000), length: 200_000 }).catch(() => ''), cwd)
  const there = (await Promise.all(recent.slice(0, 10).map(async p => ((await $.fs.exists(p).catch(() => false)) ? p : '')))).filter(Boolean).slice(0, 5)
  return [
    ...(up === '' ? [] : [go(up, '↑', t('One level up'), cut(up, 40))]),
    ...below.map(f => go(`${cwd.replace(/[\\/]+$/, '')}${sep}${f.name}`, ICON.zu, f.name, t('subfolder'))),
    ...there.map(p => go(p, ICON.chats, base(p), t('used recently'))),
  ]
}

async function openMenu($: EngineInterface, menu: Menu) {
  if (bar.menu === menu) return set($, { menu: null })
  let items: Item[] = []
  if (menu === 'modell') items = await modelItems($)
  if (menu === 'denken') {
    const now = await readEffort($)
    items = Object.entries(EFFORT).map(([id, x]) => ({ id, icon: moon(x.full), name: t(x.name), note: t(x.note), isNow: id === now, act: { kind: 'command', command: 'effort', args: id } }))
    // Not a level of its own: it comes on top of one, for this chat alone, and is switched off with a word.
    items.push({ id: 'ultra', icon: ICON.gehirn, name: 'Ultracode', note: bar.isUltra ? t('on, Enter turns it off') : t('many agents at once, this chat only'), isNow: false, act: { kind: 'command', command: 'effort', args: bar.isUltra ? 'ultracode off' : 'ultracode' } })
  }
  if (menu === 'kontext') items = [{ id: 'platz', icon: ICON.ok, name: t('Summarize'), note: t('makes room, Claude keeps what matters'), isNow: false, act: { kind: 'platz' } }, { id: 'neu', icon: ICON.neu, name: t('New chat'), note: t('starts empty'), isNow: false, act: { kind: 'neu' } }]
  if (menu === 'git') { await look($); items = await gitItems($) }
  if (menu === 'ordner') items = await folderItems($)
  await set($, { menu, items, index: Math.max(0, items.findIndex(i => i.isNow)) })
}

async function newChat($: EngineInterface) {
  const r = await $.session.load({ messages: [] }).catch(() => ({ skip: t('Claude is still working. Press Esc to stop it, or open the chat to the right.') }))
  if (r.skip !== undefined) return $.ui.toast(r.skip)
  await reset($)
}

/** What an /effort did: a level, or Ultracode on or off. */
async function heard($: EngineInterface, args: string) {
  if (/^ultracode\b/.test(args)) await set($, { isUltra: !/\boff\b/.test(args) })
  else if (EFFORT[args]) await setEffort($, args)
}

/** Runs a command of Claude Code's. Where a mod may not, the person still may: it waits in the prompt box for their Enter. */
async function command($: EngineInterface, name: string, args: string): Promise<boolean> {
  if (await $.command.run({ command: name, args }).then(() => true, () => false)) return true
  if ((await $.prompt.read()).text === '') { await $.prompt.fill({ text: `/${name} ${args}`.trim() }); $.ui.toast(t('Press Enter now to confirm')) }
  else $.ui.toast(t('That did not work just now'))
  return false
}

/** What a /voice did: a call began or ended; whether dictation is on Claude Code keeps in its own settings. */
async function heardVoice($: EngineInterface, args: string) {
  const own = await $.fs.read(`${await claudeHome($)}/settings.json`).then(t => JSON.parse(t) as { voiceEnabled?: unknown; voice?: { enabled?: unknown } }, () => undefined).catch(() => undefined)
  await set($, { isCall: args === 'call' || (bar.isCall && args !== 'hangup' && args !== 'off'), isVoice: (own?.voice?.enabled ?? own?.voiceEnabled) === true })
}

async function pick($: EngineInterface, item: Item | undefined) {
  if (item?.act.kind === 'modelle') {
    const items = item.act.isOlder ? olderItems() : await modelItems($)
    return set($, { items, index: Math.max(0, items.findIndex(i => i.isNow)) })
  }
  await set($, { menu: null })
  if (item === undefined || item.isNow) return
  const { act } = item
  if (act.kind === 'neu') return newChat($)
  if (act.kind === 'platz') { await $.session.compact().catch(() => $.ui.toast(t('That works once Claude is done and there is something to summarize'))); return }
  if (act.kind === 'command') {
    if ((await command($, act.command, act.args)) && act.command === 'effort') await heard($, act.args)
  } else if (act.kind === 'git') {
    const ran = await $.process.run(['git', ...act.args], { cwd: bar.folder, timeoutMs: 20_000 }).catch(() => undefined)
    if (ran?.exitCode !== 0) $.ui.toast(ran?.stderr.trim().split('\n')[0] || t('Git did not answer'))
  }
  await bumpRev($)
}

const TOP = ['neu', 'rechts', 'unten', 'tab', 'dateien', 'gehirn', 'chats', 'konnektoren', 'einstellungen'] as const
const CHIPS = ['modell', 'denken', 'kontext', 'usage', 'git', 'ordner', 'voice', 'anruf'] as const
/** Cells the wave beside a sign takes while it is on. */
const WAVE = 5
type Spot = (typeof TOP)[number] | (typeof CHIPS)[number]
const SPOTS: readonly Spot[] = [...TOP, ...CHIPS]

async function press($: EngineInterface, id: Spot) {
  if (id === 'neu') { await set($, { menu: null }); return newChat($) }
  if (id === 'rechts' || id === 'unten' || id === 'tab') { await set($, { menu: null }); return openChat($, id) }
  if (id === 'dateien' || id === 'gehirn' || id === 'chats' || id === 'konnektoren' || id === 'einstellungen') { await set($, { menu: null }); return togglePanel($, id, false) }
  if (id === 'voice' || id === 'anruf') {
    // Without a word /voice turns dictation on or off, as it was last used.
    const args = id === 'voice' ? '' : bar.isCall ? 'hangup' : 'call'
    await set($, { menu: null })
    if (await command($, 'voice', args)) await heardVoice($, args)
    return
  }
  return openMenu($, id)
}

/** Moves the highlight of the bar: sideways within its row, up and down between the two. */
export function walk(index: number, key: string): number {
  const isTop = index < TOP.length, from = isTop ? 0 : TOP.length, count = isTop ? TOP.length : CHIPS.length
  if (key === 'left' || key === 'right') return from + ((index - from + (key === 'right' ? 1 : count - 1)) % count)
  return isTop ? TOP.length + Math.min(index, CHIPS.length - 1) : index - TOP.length
}

// ---- drawing

export async function drawBar($: EngineInterface, e: RenderInput<'AbovePrompt', 'terminal'>): Promise<RenderElement> {
  const { Box, Button, Client, Text } = $.ui.resolve(e)
  isFolded = e.props.isCollapsed
  const b = await read($, state), level = EFFORT[await readEffort($)], rev = await readRev($)
  if (rev !== seenRev) { seenRev = rev; void look($).catch(() => {}) }
  const busy = (await readAgents($)).filter(a => a.id !== 'main' && a.state === 'run').length
  // In a window with room the two rows stand in a frame; in a small one the chat needs the rows more.
  const hasTop = S.leiste || b.menu === 'leiste', hasChips = S.info || b.menu !== null, isFramed = (hasTop || hasChips) && e.props.bodyColumns >= 60 && (e.viewport?.rows ?? 0) >= 34
  const width = e.props.bodyColumns - (isFramed ? 4 : 0), on = b.menu === 'leiste' ? SPOTS[b.index] : undefined

  const count = busy > 0 ? ` ${busy}` : ''
  const name = ([icon, word]: string[]) => `${icon} ${word}`, open = [[ICON.neu, t('New chat')], [ICON.rechts, t('Right')], [ICON.unten, t('Below')], [ICON.tab, t('Tab')]].map(name), tabs = [[ICON.dateien, t('Files')], [ICON.gehirn, `${t('Network')}${count}`], [ICON.chats, t('Chats')]]
  const top = fit([
    [...open, ...[...tabs, [ICON.konnektoren, t('Connectors')], [ICON.optionen, t('Settings')]].map(name)],
    [...open, ...tabs.map(name), ICON.konnektoren, ICON.optionen],
    [`${ICON.neu} ${t('New')}`, ICON.rechts, ICON.unten, ICON.tab, ...tabs.map(name), ICON.konnektoren, ICON.optionen],
    [ICON.neu, ICON.rechts, ICON.unten, ICON.tab, ICON.dateien, `${ICON.gehirn}${count}`, ICON.chats, ICON.konnektoren, ICON.optionen],
  ], width)
  const model = modelName(b.model) || t('Model'), folder = base(b.folder) || b.folder, percent = `${Math.round(b.usage.percent)} %`, limit = tightest(b.usage.limits, Date.now()), spent = limit === undefined ? '–' : `${Math.round(limit)} %`
  const git = typeof b.git === 'object' && b.git !== null ? b.git : undefined
  const marks = git ? `${git.changed > 0 ? ` ±${git.changed}` : ''}${git.ahead > 0 ? ` ↑${git.ahead}` : ''}${git.behind > 0 ? ` ↓${git.behind}` : ''}` : ''
  const think = moon(level?.full ?? 50), ultra = b.isUltra ? ' + Ultracode' : ''
  const voice = [b.isVoice, b.isCall].map(isLive => ' '.repeat(3 + (isLive ? WAVE + 1 : 0)))
  const chips = fit([
    [`${ICON.modell} ${model}`, `${think} ${level ? t('Thinking: {0}', t(level.name)) : t('Thinking')}${ultra}`, `${t('Context')} ${GAUGE} ${percent}`, `${t('Usage')} ${GAUGE} ${spent}`, git ? `${ICON.git} ${cut(git.branch, 24)}${marks}${git.remote ? '' : ` · ${t('local')}`}` : `${ICON.git} ${t('no Git')}`, `${ICON.ordner} ${cut(folder, 24)}`].map(l => `${l} ${ICON.auf}`).concat(voice),
    [`${ICON.modell} ${model}`, `${think} ${t(level?.name ?? 'Thinking')}${ultra}`, `${t('Context')} ${GAUGE}`, `${t('Usage')} ${GAUGE}`, git ? `${ICON.git} ${cut(git.branch, 12)}${marks}` : `${ICON.git} ${t('no Git')}`, `${ICON.ordner} ${cut(folder, 12)}`, ...voice],
    [`${ICON.modell} ${model.split(' ')[0]}`, think, `${t('Context')} ${GAUGE}`, `${t('Usage')} ${GAUGE}`, git ? `${ICON.git}${marks}` : `${ICON.git} –`, ICON.ordner, ...voice],
    [`${ICON.modell} ${model.split(' ')[0]}`, think, `${t('Context')[0]} ${percent}`, `${t('Usage')[0]} ${spent}`, git ? `${ICON.git}${marks}` : `${ICON.git} –`, ICON.ordner, ...voice],
  ], width - (isFramed ? 10 : 0))

  // The upper row does something, the lower one tells something: only the upper one looks like buttons.
  const pill = (id: Spot, name: string, isTop: boolean) => {
    // The arrow turns while its menu stands open above it.
    const label = id === b.menu && name.endsWith(ICON.auf) ? name.slice(0, -1) + ICON.hoch : name
    const isOn = id === on || id === b.menu, isWarm = (id === 'gehirn' && busy > 0) || (id === 'kontext' && b.usage.percent >= 80) || (id === 'usage' && (limit ?? 0) >= 80)
    const [before, after] = label.split(GAUGE)
    if (after !== undefined) {
      // A gauge never gets a ground, under the mouse, open or picked: its colours would be torn apart. The arrow says that it is open.
      const isPicked = id === on
      return calm({ Box, Button, Text }, id, before!.trim(), () => press($, id), <Text bold={isWarm || isPicked} underline={focused === id || isPicked} color={isWarm ? 'warning' : isPicked ? P.accent : P.soft}> {before}{gauge({ Text }, id === 'usage' ? limit ?? 0 : b.usage.percent, P.accent, P.raised)}{after} </Text>)
    }
    if (isOn || isTop) return button({ Box, Button, Text }, id, label, () => press($, id), isOn ? { ground: P.accent, ink: P.on, isBold: true } : { ground: P.raised, ink: isWarm ? P.accent : P.text, isBold: isWarm })
    return button({ Box, Button, Text }, id, label, () => press($, id), { ink: P.soft })
  }
  // Microphone and phone share a pill. Windows Terminal draws both wider than their cell, and only a line in the middle of a cell between them puts each in the middle of its half (measured, to a pixel).
  const talk = (id: 'voice' | 'anruf') => {
    const isVoice = id === 'voice', isLive = isVoice ? b.isVoice : b.isCall, ground = id === on ? P.accent : P.raised, ink = id === on ? P.on : isLive ? P.accent : P.soft
    const cap = (sign: string) => (S.rund ? <Text color={ground}>{sign}</Text> : <Text backgroundColor={ground}> </Text>)
    const sign = <Text>{isVoice && cap(LEFT)}<Text backgroundColor={ground} color={ink}>{isVoice ? '' : ' '}<Text underline={focused === id}>{isVoice ? ICON.mikro : ICON.telefon}</Text>{isVoice || isLive ? '  ' : ' '}</Text>{!isVoice && !isLive && cap(RIGHT)}</Text>
    // Where one half is lit, the light ends where the line was.
    const middle = on === 'voice' ? <Text color={P.accent} backgroundColor={P.raised}>▌</Text> : <Text color={on === id ? P.raised : P.line} backgroundColor={ground}>{on === id ? '▌' : '│'}</Text>
    return <Box flexShrink={0}>{calm({ Box, Button, Text }, id, isVoice ? t('Voice input') : t('Call'), () => press($, id), sign, [], isVoice ? undefined : middle)}{isLive && <Client key={`welle:${id}`} module="./welle.tsx" props={{ cells: WAVE, ink, ground, end: isVoice || !S.rund ? ' ' : RIGHT, isStill: !S.bewegung }} width={WAVE + 1} height={1} />}</Box>
  }
  const upper = <Box justifyContent="space-between"><Box gap={1}>{TOP.slice(0, 4).map((id, i) => pill(id, top[i]!, true))}</Box><Box gap={1}>{TOP.slice(4).map((id, i) => pill(id, top[i + 4]!, true))}</Box></Box>
  const lower = <Box justifyContent="space-between"><Box gap={1}>{CHIPS.slice(0, 6).flatMap((id, i) => [...(isFramed && i > 0 ? [<Text color={P.line}>│</Text>] : []), pill(id, chips[i]!, false)])}</Box><Box flexShrink={0}>{talk('voice')}{talk('anruf')}</Box></Box>
  return (
    <Box flexDirection="column" width={e.props.bodyColumns}>
      {b.menu !== null && b.menu !== 'leiste' && drawMenu($, e, b)}
      {isFramed
        ? <Box flexDirection="column" borderStyle="round" borderColor={P.line} paddingX={1}>{hasTop && upper}{hasTop && hasChips && <Text color={P.line}>{'─'.repeat(width)}</Text>}{hasChips && lower}</Box>
        : <Box flexDirection="column">{hasTop && upper}{hasChips && lower}</Box>}
    </Box>
  )
}

const title = (menu: Exclude<Menu, 'leiste'>) => ({ modell: `${ICON.modell} ${t('Model')}`, denken: `◑ ${t('How hard should Claude think?')}`, kontext: `◔ ${t('Context: how full this chat is')}`, usage: `◔ ${t('Usage: how much of your limit is used')}`, git: `${ICON.git} Git`, ordner: `${ICON.ordner} ${t('Change folder')}` })[menu]

function drawMenu($: EngineInterface, e: RenderInput<'AbovePrompt', 'terminal'>, b: BarState): RenderElement {
  const { Box, Button, Text } = $.ui.resolve(e)
  const menu = b.menu as Exclude<Menu, 'leiste'>, inner = Math.min(72, e.props.bodyColumns - 4), now = Date.now()
  const facts: RenderElement[] = []
  if (menu === 'kontext' || menu === 'usage') {
    const line = (name: string, percent: number, note: string) => {
      const size = Math.max(6, Math.min(24, inner - 37)), full = filled(percent, size)
      return <Text wrap="truncate-end">{pad(name, 11)}<Text color={percent >= 80 ? 'warning' : P.accent}>{'━'.repeat(full)}</Text><Text color={P.line}>{'─'.repeat(size - full)}</Text> {`${Math.round(percent)} %`.padStart(5)}  <Text dimColor>{note}</Text></Text>
    }
    if (menu === 'kontext') facts.push(line(t('Context'), b.usage.percent, b.usage.tokens > 0 ? t('{0} of {1}', kilo(b.usage.tokens), kilo(b.usage.window)) : t('still empty')))
    if (menu === 'usage' && b.usage.limits.length === 0) facts.push(<Text color={P.dim}>{t('Not known yet, comes with the first reply.')}</Text>)
    if (menu === 'usage') for (const l of b.usage.limits) facts.push(line(t(l.name), l.percent, l.resetsAt > now ? t('resets in {0}', l.resetsAt - now > 86_400_000 ? t('{0} days', Math.round((l.resetsAt - now) / 86_400_000)) : dauer(l.resetsAt - now).replace(/ \d+ s$/, '')) : ''))
    if (menu === 'usage' && b.usage.usd > 0) facts.push(<Text dimColor>{t('This chat: ≈ {0} $ (estimate, included in the plan)', decimal(b.usage.usd, 2))}</Text>)
  }
  if (menu === 'git') {
    const g = b.git
    if (g === 'fehlt') facts.push(<Text color="warning">{ICON.warnung} {t('Git is not installed on this computer.')}</Text>)
    else if (g === 'gesperrt') facts.push(<Text color="warning">{ICON.warnung} {t('Claude may not start programs in this folder right now.')}</Text>)
    else if (g === 'stumm') facts.push(<Text color="warning">{ICON.warnung} {t('Git does not answer in this folder right now.')}</Text>)
    else if (g === null) facts.push(<Text>{t('There is no Git in this folder yet.')}</Text>)
    else {
      facts.push(g.remote ? <Text wrap="truncate-end"><Text color="success">{ICON.ok}</Text> {t('Connected to {0}', g.remote)}</Text> : <Text><Text color="warning">{ICON.ring}</Text> {t('On this computer only, not connected to GitHub')}</Text>)
      const words = [g.changed > 0 ? many(g.changed, '{0} file changed', '{0} files changed') : t('nothing changed'), g.ahead > 0 ? t('{0} not pushed yet', g.ahead) : '', g.behind > 0 ? t('{0} not pulled yet', g.behind) : ''].filter(Boolean)
      facts.push(<Text dimColor>{words.join(' · ')}</Text>)
    }
  }
  if (menu === 'ordner') facts.push(<Text dimColor wrap="truncate-middle">{b.folder}</Text>)
  const foot = menu === 'modell' || menu === 'denken' ? `${t('Also for new chats')} · ` : ''
  const room = Math.max(3, e.props.maxRows - 6 - facts.length), first = Math.max(0, Math.min(b.index - Math.floor(room / 2), b.items.length - room))
  const shown = b.items.slice(first, first + room), side = Math.min(28, Math.max(12, ...shown.map(i => cells(i.name) + 2)))
  return (
    <Box flexDirection="column" borderStyle="round" borderColor={P.accent} backgroundColor={P.surface} paddingX={1} width={inner + 4}>
      <Text bold color={P.accent}>{title(menu)}{b.items.length > room ? <Text color={P.dim}>  {t('{0} of {1}', b.index + 1, b.items.length)}</Text> : ''}</Text>
      {facts}
      {shown.map((item, i) => {
        const isOn = first + i === b.index, name = cut(item.name, side - 1)
        const left = ` ${item.icon} ${name}${' '.repeat(Math.max(1, side - cells(name)))}`, note = cut(item.note, inner - cells(left) - 3)
        const tail = `${' '.repeat(Math.max(1, inner - cells(left) - cells(note) - 2))}${item.isNow ? ICON.ok : ' '} `
        return (
          <Button key={`wahl:${item.id}`} plain onPress={() => pick($, item)}>
            {isOn ? <Text bold backgroundColor={P.accent} color={P.on}>{left}{note}{tail}</Text> : <Text>{left}<Text dimColor>{note}</Text><Text color="success">{tail}</Text></Text>}
          </Button>
        )
      })}
      <Text dimColor wrap="truncate-end">{inner < 62 ? '' : foot}{b.items.length > 0 ? `${t('↑↓ choose · Enter take')} · ` : ''}{t('Esc close')}</Text>
    </Box>
  )
}

// ---- wiring

/** Closes an open menu, so that it does not stand there armed once a question is answered. */
export async function closeMenu($: EngineInterface) { await set($, { menu: null }) }

export async function startBar($: EngineInterface) {
  await set($, { ...EMPTY, usage: await measured($, await $.session.usage()) })
  await registerCommand($)
  void look($).catch(() => {})
  void heardVoice($, '').catch(() => {})
}

/** Again after a change of the language, which its description is in. */
export async function registerCommand($: EngineInterface) {
  await $.command.register({ name: 'shellaris', description: t('Opens files, network, chats, connectors, settings or the button bar'), argumentHint: `[${[...TABS.map(x => x.word), 'Bar'].map(w => t(w).toLowerCase()).join('|')}]`, immediate: true })
}

export function registerBar(on: On) {
  on('session.measure', async ($, e, next) => { await set($, { usage: await measured($, e) }); return next(e) })
  on('command.run', { command: ['model', 'effort', 'cd', 'clear', 'resume', 'branch', 'voice'] }, async ($, e, next) => {
    const r = await next(e)
    if (e.command === 'effort') await heard($, e.args.trim())
    if (e.command === 'voice') await heardVoice($, e.args.trim())
    await bumpRev($)
    return r
  })
  on('command.run', { command: 'shellaris' }, async ($, e) => {
    const what = e.args.trim().toLowerCase()
    const tab = TABS.find(x => [x.id, x.word, t(x.word)].some(w => w.toLowerCase() === what))
    if (tab !== undefined) { await togglePanel($, tab.id, true); return { text: t('{0}: arrow keys move, Enter opens, Esc goes back.', t(tab.word)) } }
    await makeRoom($)
    await set($, { menu: 'leiste', index: 0 })
    return { text: t('Button bar: arrow keys move, Enter presses, Esc leaves it. Keys: F2 bar, F3 files, F4 network, F5 chats, F6 settings, F7 connectors.') }
  })

  on('ui.key', { component: ['Prompt', 'Pane', 'AbovePrompt'], key: ['f2', 'f3', 'f4', 'f5', 'f6', 'f7'] }, async ($, e) => {
    if (e.key === 'f2') {
      // Never arm what cannot be seen: the next Enter would press it.
      if (isAsking) return {}
      if (isFolded) { $.ui.toast(t('The bar is folded away. Click the line above it to bring it back.')); return {} }
      if (bar.menu === null) await makeRoom($)
      await set($, bar.menu === null ? { menu: 'leiste', index: 0 } : { menu: null })
    } else { await set($, { menu: null }); await togglePanel($, TABS.find(x => x.fkey === e.key)?.id ?? 'einstellungen', true) }
    return {}
  })
  // While the highlight or a menu is on, the arrows are its; a message in the prompt box always wins over it.
  on('ui.key', { component: 'Prompt', key: ['up', 'down', 'left', 'right', 'return', 'escape'] }, async ($, e, next) => {
    const { menu, index, items } = bar
    if (menu === null || isFolded || isAsking) return next(e)
    if (e.key === 'escape') { await set($, { menu: null }); return {} }
    if ((await $.prompt.read()).text !== '') { await set($, { menu: null }); return next(e) }
    if (menu === 'leiste') {
      if (e.key === 'return') void press($, SPOTS[index]!).catch(() => {})
      else await set($, { index: walk(index, e.key) })
    } else if (e.key === 'return') void pick($, items[index]).catch(() => {})
    else if (items.length > 0 && (e.key === 'up' || e.key === 'down')) await set($, { index: (index + (e.key === 'down' ? 1 : items.length - 1)) % items.length })
    return {}
  })

  // The wave is part of its button, but a drawing of its own.
  on('ui.message', { element: ['welle:voice', 'welle:anruf'] }, async ($, e, next) => { await press($, e.element === 'welle:voice' ? 'voice' : 'anruf'); return next(e) })
  // Another mod may draw a row of its own here: hidden unless wanted, and ours stays next to the prompt.
  on('ui.render', { component: 'AbovePromptList' }, ($, e, next) => next({ ...e, props: { ...e.props, rows: e.props.rows.filter(r => S.fremde || r.plugin === 'shellaris').sort((a, b) => Number(a.plugin === 'shellaris') - Number(b.plugin === 'shellaris')) } }))
  // The hints go, the permission mode stays: Claude Code always shows that itself.
  on('ui.render', { component: 'PromptHint' }, ($, e, next) => (e.surface !== 'terminal' || S.modus ? next(e) : $.ui.resolve(e).Box({})))
  // Model, folder and branch now stand in the chips, so the line under the prompt says which keys there are.
  on('ui.render', { component: 'StatusLine' }, ($, e, next) => {
    if (e.props.isManaged) return next(e)
    if (!S.tasten) return $.ui.resolve(e).Box({})
    const { Box, Text } = $.ui.resolve(e), keys = [['F2', t('Bar')], ...TABS.map(x => [x.fkey.toUpperCase(), t(x.word)]).sort(([a], [b]) => (a! < b! ? -1 : 1)), ...(e.props.columns >= 124 ? [[t('Alt + arrows'), t('change window')]] : [])]
    const line = <Text wrap="truncate-end">{keys.map(([key, what]) => <Text>{tag({ Text }, key!, { ground: P.raised, ink: P.soft, isBold: true })}<Text color={P.dim}> {what}   </Text></Text>)}</Text>
    // A free row keeps it off the frame of the prompt box, where there is one to spare.
    return <Box flexDirection="column">{e.props.maxRows > 2 && (e.viewport?.rows ?? 0) >= 34 && <Text> </Text>}{line}</Box>
  })
}
