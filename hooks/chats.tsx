// The "Chats" tab: which chats are open right now and what they do, and older ones to go on with, here or beside this one.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderElement, RenderInput } from 'claude-code'

import { button } from './pill'
import { claudeHome, P } from './settings'
import { reset } from './activity'
import { later, t } from './i18n'
import { readTab } from './state'
import { base, cells, cut, ICON, slash } from './ui'

const chats = atom({ plugin: 'shellaris', key: 'chats' } as const, { all: false, picked: null, tick: 0 }, { shape: 'chats-1' })

/** `job`: the chat runs in the background, where only `claude attach` reaches it. */
export type Open = { id: string; name: string; cwd: string; status: string; at: number; job?: string }
export type Saved = { id: string; title: string; cwd: string; at: number }

/** One of Claude Code's own records of a running chat; undefined for what is none. */
export function openFrom(json: string): Open | undefined {
  try {
    const d = JSON.parse(json) as Record<string, unknown>
    if (typeof d.sessionId !== 'string' || typeof d.cwd !== 'string' || (d.kind !== 'interactive' && d.kind !== 'bg')) return undefined
    const job = d.kind === 'bg' && typeof d.jobId === 'string' ? { job: d.jobId } : {}
    return { id: d.sessionId, name: typeof d.name === 'string' && d.name !== '' && d.name !== d.jobId ? d.name : base(d.cwd), cwd: d.cwd, status: String(d.status), at: Number(d.updatedAt) || 0, ...job }
  } catch {
    return undefined
  }
}

/** Title and folder from the end of a transcript: the name someone gave it, else Claude's, else the last prompt. */
export function savedFrom(tail: string): { title: string; cwd: string } | undefined {
  const last: Record<string, string> = {}
  for (const line of tail.split('\n')) {
    const kind = /^\{"type":"(custom-title|ai-title|agent-name|last-prompt)"/.exec(line)?.[1]
    if (kind === undefined && !line.includes('"cwd":"')) continue
    try {
      const d = JSON.parse(line) as Record<string, unknown>
      const text = d.customTitle ?? d.aiTitle ?? d.agentName ?? d.lastPrompt
      if (kind !== undefined && typeof text === 'string' && text.trim() !== '') last[kind] = text.replace(/\s+/g, ' ').trim()
      if (typeof d.cwd === 'string') last.cwd = d.cwd
    } catch {
      // The first line of a tail is usually cut in half.
    }
  }
  const title = last['custom-title'] ?? last['ai-title'] ?? last['agent-name'] ?? last['last-prompt']
  return title === undefined ? undefined : { title, cwd: last.cwd ?? '' }
}

export function vor(ms: number): string {
  const min = Math.floor(ms / 60_000)
  if (min < 1) return t('just now')
  if (min < 60) return t('{0} min ago', min)
  if (min < 1440) return t('{0} h ago', Math.floor(min / 60))
  return min < 2880 ? t('yesterday') : t('{0} days ago', Math.floor(min / 1440))
}

async function openChats($: EngineInterface): Promise<Open[]> {
  const dir = `${await claudeHome($)}/sessions`
  const files = (await $.fs.list(dir).catch(() => [])).filter(f => f.name.endsWith('.json'))
  const all = await Promise.all(files.map(f => $.fs.read(`${dir}/${f.name}`).then(openFrom, () => undefined)))
  return all.filter(c => c !== undefined).sort((a, b) => b.at - a.at)
}

// Titles by file and age: a transcript is read again only after it grew.
const titles = new Map<string, { at: number; saved: Saved | undefined }>()

async function savedChats($: EngineInterface, isAll: boolean): Promise<Saved[]> {
  const here = slash((await $.session.info()).transcriptPath).replace(/\/[^/]*$/, '')
  const projects = `${await claudeHome($)}/projects`
  const dirs = isAll ? (await $.fs.list(projects).catch(() => [])).filter(d => d.kind === 'dir').map(d => `${projects}/${d.name}`) : here === '' ? [] : [here]
  const lists = await Promise.all(dirs.map(async dir => (await $.fs.list(dir).catch(() => [])).filter(f => f.kind === 'file' && f.name.endsWith('.jsonl')).map(f => ({ ...f, path: `${dir}/${f.name}` }))))
  const newest = lists.flat().sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, 30)
  const found = await Promise.all(newest.map(async f => {
    const known = titles.get(f.path)
    if (known?.at === f.mtimeMs) return known.saved
    const tail = await $.fs.read(f.path, { offset: Math.max(0, f.size - 65_536), length: 65_536 }).catch(() => '')
    const it = savedFrom(tail)
    const saved = it && { id: f.name.replace(/\.jsonl$/, ''), title: it.title, cwd: it.cwd, at: f.mtimeMs }
    titles.set(f.path, { at: f.mtimeMs, saved })
    return saved
  }))
  return found.filter(c => c !== undefined)
}

let exe: string[] | undefined
/** The claude to start: its full path, since Windows Terminal may have been opened before it was on the PATH. */
async function claude($: EngineInterface): Promise<string[]> {
  if (exe === undefined) {
    const found = await $.process.run(['where', 'claude']).then(r => r.stdout.split(/\r?\n/).filter(Boolean), () => undefined)
    const native = found?.find(f => f.toLowerCase().endsWith('.exe')), usual = `${await $.env.get('USERPROFILE')}\\.local\\bin\\claude.exe`
    // Where nothing may be started nothing was found either: the usual place, and a new look next time.
    if (found === undefined) return [(await $.fs.exists(usual).catch(() => false)) ? usual : 'claude']
    exe = native ? [native] : ['cmd', '/c', 'claude']
  }
  return exe
}

/** The arguments of `wt` for one more chat; `;` separates commands there, so one inside a path is escaped. */
export function wtArgs(where: 'rechts' | 'unten' | 'tab', folder: string, command: string[]): string[] {
  const place = where === 'tab' ? ['new-tab'] : ['split-pane', where === 'rechts' ? '-V' : '-H']
  // A trailing backslash would swallow the closing quote of its argument.
  return ['wt', '-w', '0', ...place, '-d', folder.replace(/\\$/, '\\.'), ...command].map(a => a.replace(/;/g, '\\;'))
}

/** One argument as Git Bash and PowerShell both take it word for word; undefined for one that no quotes keep whole in both. */
export function quoted(a: string): string | undefined {
  if (/^[\w:./-]+$/.test(a)) return a
  return !/['‘’‚‛]/.test(a) ? `'${a}'` : /[$`"“”„]/.test(a) ? undefined : `"${a}"`
}

/** Opens another chat in Windows Terminal: beside this one, below it, or in a tab; `args` tell claude which old one to go on with. */
export async function openChat($: EngineInterface, where: 'rechts' | 'unten' | 'tab', args: string[] = [], folder?: string) {
  // shortcut: Windows Terminal only, add tmux and other terminals when someone needs them.
  if ((await $.session.info()).platform !== 'windows') return $.ui.toast(t('Split chats need Windows Terminal'))
  const command = wtArgs(where, folder || (await $.session.cwd()), [...(await claude($)), ...args])
  // The second place is where Windows keeps it when the PATH of this chat does not lead there.
  let isOpen = false
  for (const wt of ['wt', `${await $.env.get('LOCALAPPDATA')}\\Microsoft\\WindowsApps\\wt.exe`]) isOpen ||= (await $.process.run([wt, ...command.slice(1)], { timeoutMs: 15_000 }).catch(() => undefined))?.exitCode === 0
  if (!isOpen) {
    // In a background chat of a folder nobody approved a mod may start nothing. The person may: the command waits in
    // their prompt box, and the "!" they type makes it one (a filled one would only be a message to Claude).
    const line = command.map(quoted)
    if (line.includes(undefined)) return $.ui.toast(t('Windows Terminal could not be opened'))
    if ((await $.prompt.read()).text !== '') return $.ui.toast(t('Send or delete your text first, then press again'))
    await $.prompt.fill({ text: line.join(' '), cursor: 0 })
    return $.ui.toast(t('Now type ! and press Enter, then the chat opens'), { timeoutMs: 15_000 })
  }
  $.ui.toast(where === 'tab' ? t('New tab opened') : t('Switch chats: Alt + arrow keys, or click'), { timeoutMs: 7000 })
}

async function resumeHere($: EngineInterface, id: string) {
  const r = await $.session.load({ id }).catch(() => ({ skip: t('That works once Claude is done') }))
  if (r.skip !== undefined) return $.ui.toast(r.skip)
  await reset($)
}

const STATUS: Record<string, { icon: string; word: string; color: 'accent' | 'warning' | 'success' }> = {
  busy: { icon: ICON.laeuft, word: later('working'), color: 'accent' },
  waiting: { icon: ICON.frage, word: later('waiting for you'), color: 'warning' },
  idle: { icon: ICON.ok, word: later('ready'), color: 'success' },
}

export async function drawChats($: EngineInterface, e: RenderInput<'Pane'>): Promise<RenderElement> {
  const { Box, Button, Text } = $.ui.resolve(e)
  const { all, picked } = await read($, chats)
  const [running, saved, me, cwd] = await Promise.all([openChats($), savedChats($, all), $.session.id(), $.session.cwd()])
  const now = Date.now(), width = e.props.bodyColumns
  const older = saved.filter(s => !running.some(o => o.id === s.id))
  const line = (left: string, right: string) => {
    const name = cut(left, width - cells(right) - 5)
    return { name, gap: ' '.repeat(Math.max(1, width - 3 - cells(name) - cells(right))) }
  }
  const pill = (key: string, label: string, onPress: () => Promise<unknown>, isMain = false) => button({ Box, Button, Text }, key, label, onPress, isMain ? { ground: P.accent, ink: P.on, isBold: true } : { ground: P.raised, ink: P.text })
  const places = (id: string, args: string[], folder: string) => [
    pill(`right:${id}`, `${ICON.rechts} ${t('Right')}`, () => openChat($, 'rechts', args, folder)),
    pill(`down:${id}`, `${ICON.unten} ${t('Below')}`, () => openChat($, 'unten', args, folder)),
    pill(`tab:${id}`, `${ICON.tab} ${t('Tab')}`, () => openChat($, 'tab', args, folder)),
  ]
  const toggle = (id: string) => update($, chats, s => ({ ...s, picked: s.picked === id ? null : id }))
  return (
    <Box flexDirection="column">
      <Box gap={1} flexWrap="wrap">
        {pill('chat:rechts', `${ICON.rechts} ${t('Right')}`, () => openChat($, 'rechts'), true)}
        {pill('chat:unten', `${ICON.unten} ${t('Below')}`, () => openChat($, 'unten'))}
        {pill('chat:tab', `${ICON.tab} ${t('New tab')}`, () => openChat($, 'tab'))}
      </Box>
      <Text dimColor wrap="truncate-end">{t('opens a new chat beside this one')}</Text>
      <Text> </Text>
      <Box overflowY="scroll" flexDirection="column">
        <Text bold>{t('Open now')} <Text dimColor>{running.length}</Text></Text>
        {running.map(c => {
          const s = STATUS[c.status] ?? { icon: ICON.ring, word: c.status, color: 'success' as const }
          const word = c.job !== undefined && c.status === 'idle' ? t('in the background') : t(s.word), { name, gap } = line(c.id === me ? t('{0} (this one)', c.name) : c.name, word)
          const row = [<Text color={s.color === 'accent' ? P.accent : s.color}>{s.icon}</Text>, ` ${name}${gap}`, <Text dimColor>{word}</Text>]
          if (c.job === undefined || c.id === me) return <Text wrap="truncate-end">{row}</Text>
          return (
            <Box flexDirection="column">
              <Button key={`open:${c.id}`} plain onPress={() => toggle(c.id)}>{row}</Button>
              {picked === c.id && <Box gap={1} flexWrap="wrap" paddingLeft={2} marginBottom={1}>{places(c.id, ['attach', c.job], c.cwd)}</Box>}
            </Box>
          )
        })}
        <Text> </Text>
        <Box gap={1}>
          <Text bold>{t('Earlier chats')}</Text>
          <Button key="chat:all" plain dimColor onPress={() => update($, chats, c => ({ ...c, all: !c.all, picked: null }))}>{all ? `‹ ${t('this folder only')}` : `${t('all folders')} ›`}</Button>
        </Box>
        {older.length === 0 && <Text dimColor>{all ? t('No earlier chats yet.') : t('No earlier chats in this folder yet.')}</Text>}
        {older.map(c => {
          const { name, gap } = line(c.title, vor(now - c.at))
          const isHere = slash(c.cwd).toLowerCase() === slash(cwd).toLowerCase()
          return (
            <Box flexDirection="column">
              <Button key={`old:${c.id}`} plain onPress={() => toggle(c.id)}>
                <Text color={P.accent}>{picked === c.id ? ICON.auf : ICON.zu}</Text> {name}{gap}<Text dimColor>{vor(now - c.at)}</Text>
              </Button>
              {picked === c.id && (
                <Box flexDirection="column" paddingLeft={2} marginBottom={1}>
                  {c.cwd !== '' && <Text dimColor wrap="truncate-middle">{ICON.ordner} {c.cwd}</Text>}
                  <Box gap={1} flexWrap="wrap">
                    {/* Claude resumes a chat in place only from the folder it belongs to. */}
                    {isHere && pill(`here:${c.id}`, t('Open here'), () => resumeHere($, c.id), true)}
                    {places(c.id, ['--resume', c.id], c.cwd)}
                  </Box>
                </Box>
              )}
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}

/** Other chats change their records from their own processes, so the list looks again, but only while it is on show. */
export function startChats($: EngineInterface) {
  let seen = ''
  $.clock.every(3000, async () => {
    const isShown = (await readTab($)) === 'chats' && (await $.ui.panes()).some(p => p.id === 'shellaris' && p.isShown)
    if (!isShown) return
    const now = JSON.stringify((await openChats($)).map(c => [c.id, c.name, c.status])) + Math.floor(Date.now() / 60_000)
    if (now !== seen) await update($, chats, c => ({ ...c, tick: c.tick + 1 }))
    seen = now
  })
}
