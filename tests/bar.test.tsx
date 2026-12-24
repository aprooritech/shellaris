import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { line } from '../hooks/welle'

import { filled, gitFrom, modelName, recentFrom, remoteName, tightest, walk } from '../hooks/bar'
import { fit } from '../hooks/ui'
import { speak } from '../hooks/i18n'

// The texts are looked for in German, the longest of the six languages.
speak('de')

test('model ids read as their names', () => {
  expect(['claude-opus-5-6', 'claude-opus-4-8[1m]', 'claude-haiku-4-5-20251001', 'claude-sonnet-5', 'glm-9'].map(modelName)).toEqual(['Opus 5.6', 'Opus 4.8', 'Haiku 4.5', 'Sonnet 5', 'glm-9'])
})

test('git status in numbers', () => {
  expect(gitFrom('# branch.oid a\n# branch.head main\n# branch.upstream origin/main\n# branch.ab +2 -1\n1 .M N... a\n? neu.txt\n')).toEqual({ branch: 'main', changed: 2, ahead: 2, behind: 1 })
  expect(gitFrom('# branch.oid a\n# branch.head (detached)\n').branch).toBe('ohne Branch')
})

test('a remote never shows a password', () => {
  expect(['https://me:geheim@github.com/a/b.git\n', 'git@github.com:a/b.git', 'https://github.com/a/b'].map(remoteName)).toEqual(['github.com/a/b', 'github.com/a/b', 'github.com/a/b'])
})

test('recent folders: newest first, each once, not the current one', () => {
  const l = (p: string) => JSON.stringify({ project: p })
  expect(recentFrom(['t":"x"}', l('C:\\a'), l('C:\\b'), l('c:/A'), l('C:\\hier')].join('\n'), 'C:/hier')).toEqual(['c:/A', 'C:\\b'])
})

test('labels shrink until the row fits', () => {
  const steps = [['✚ Neuer Chat', '◫ Rechts'], ['✚ Neu', '◫'], ['✚', '◫']]
  expect([80, 26, 15, 3].map(w => fit(steps, w)[0])).toEqual(['✚ Neuer Chat', '✚ Neuer Chat', '✚ Neu', '✚'])
})

test('the highlight walks each row in a circle and changes rows', () => {
  expect([walk(0, 'left'), walk(8, 'right'), walk(6, 'down'), walk(9, 'left'), walk(10, 'up')]).toEqual([8, 0, 15, 16, 1])
})

test('a bar shows even a little, and never too much', () => {
  expect([filled(0, 20), filled(1, 20), filled(50, 20), filled(140, 20)]).toEqual([0, 1, 10, 20])
})

const BAND = { plugin: 'shellaris', surface: 'terminal', component: 'AbovePrompt', requestId: 'above-prompt', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 16, bodyColumns: 100, scroll: { offset: 0, bodyRows: 15 }, view: {} } } as const

test('the model menu runs the same command a person would type', async ($, on) => {
  const ran: string[] = []
  on('config.list', () => ({ value: [{ key: 'model', label: 'Model', kind: 'choice', value: 'opus', options: ['default', 'opus', 'haiku', 'opus[1m]'], provider: { plugin: 'engine', tier: 'core' }, isLocked: false }] }))
  on('session.cwd', () => ({ value: 'C:\\p' }))
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('command.run', (_, e) => { ran.push(`${e.command} ${e.args}`); return {} })
  const ui = await $.ui.mount(BAND)
  await ui.press({ key: 'modell' })
  expect(await ui.find({ key: 'wahl:opus[1m]' })).toBeUndefined()
  await ui.press({ key: 'wahl:haiku' })
  expect(ran).toEqual(['model haiku'])
  expect(await ui.find({ key: 'wahl:haiku' })).toBeUndefined()
  await ui.unmount()
})

test('the usage chip shows the limit that matters', () => {
  const five = { name: '5 hours', percent: 40, resetsAt: 100 }, week = { name: 'Week', percent: 60, resetsAt: 900 }
  expect([tightest([], 0), tightest([week, five], 50), tightest([five, { ...week, percent: 92 }], 50), tightest([{ ...five, percent: 97 }, week], 200)]).toEqual([undefined, 40, 92, 0])
})

/** The calls a drawing of the band makes, answered for a chat with this model; what it runs is noted down. */
function chatWith(on: On, model: string): string[] {
  const said: string[] = []
  on('command.run', (_, e) => { said.push(`/${e.command} ${e.args}`.trim()); return { text: '' } })
  on('fs.read', () => ({ value: '{"voice":{"enabled":true}}' }))
  on('env.get', () => ({ value: 'C:\\ich' }))
  on('config.list', () => ({ value: [{ key: 'model', label: 'Model', kind: 'choice', value: 'opus', options: ['default', 'opus', 'haiku', 'opus[1m]'], provider: { plugin: 'engine', tier: 'core' }, isLocked: false }] }))
  on('session.cwd', () => ({ value: 'C:\\p' }))
  on('session.model', () => ({ value: model }))
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  return said
}

test('microphone and phone say /voice, and the phone hangs up again', async ($, on) => {
  const said = chatWith(on, 'claude-opus-5-6'), ui = await $.ui.mount(BAND)
  await ui.press({ key: 'anruf' })
  await ui.press({ key: 'anruf' })
  await ui.press({ key: 'voice' })
  expect(said).toEqual(['/voice call', '/voice hangup', '/voice'])
  await ui.unmount()
})

test('an older model can be taken, and the newest of its family again after it', async ($, on) => {
  const said = chatWith(on, 'claude-opus-5'), ui = await $.ui.mount(BAND)
  await ui.press({ key: 'modell' })
  await ui.press({ key: 'wahl:aeltere' })
  await ui.press({ key: 'wahl:claude-opus-4-8' })
  await ui.press({ key: 'modell' })
  // "Opus" stands for the newest one: with an older one in use it must not count as chosen already.
  await ui.press({ key: 'wahl:opus' })
  expect(said).toEqual(['/model claude-opus-4-8', '/model opus'])
  await ui.unmount()
})

test('the wave has a dot in every column, reaches from top to bottom and runs on by half a cell a step', () => {
  const dots = (c: string) => [0x47, 0xb8].map(side => (c.charCodeAt(0) - 0x2800) & side), isOne = (n: number) => n > 0 && (n & (n - 1)) === 0
  const seen = Array.from({ length: 60 }, (_, t) => line(8, t))
  expect(seen.every(l => l.length === 8 && [...l].every(c => dots(c).every(isOne)))).toBe(true)
  // Two steps are one cell on.
  expect(seen[2]!.slice(0, 7)).toBe(seen[0]!.slice(1))
  expect(new Set(seen.flatMap(l => [...l].flatMap(dots))).size).toBe(8)
})
