import { expect, test } from 'claude-code/testing'

import { counts, pathIn, withAgent, withTask } from '../hooks/activity'
import { cells, describeTool, middle, rel } from '../hooks/ui'
import type { AgentNode } from '../types'
import { speak } from '../hooks/i18n'

// The texts are looked for in German, the longest of the six languages.
speak('de')

const main: AgentNode = { id: 'main', label: 'Claude', type: 'main', state: 'done', start: 0, tokens: 0, calls: 0 }

test('a streamed input names its file only once the path is whole', () => {
  expect(pathIn('{"file_path": "C:\\\\Users\\\\a')).toBeUndefined()
  expect(pathIn('{"file_path": "C:\\\\Users\\\\a b\\\\x.ts", "con')).toBe('C:/Users/a b/x.ts')
  expect(pathIn('{"content": "x"')).toBeUndefined()
})

test('lines are counted from the patch, or from a new file itself', () => {
  expect(counts([{ lines: [' a', '-b', '+c', '+d'] }])).toEqual({ plus: 2, minus: 1 })
  expect(counts([], 'a\nb\n')).toEqual({ plus: 2, minus: 0 })
  expect(counts(undefined)).toEqual({ plus: 0, minus: 0 })
})

test('main stays first and the agent list stays bounded', () => {
  let list = [main]
  for (let i = 0; i < 80; i++) list = withAgent(list, `a${i}`, a => ({ ...a, label: `n${i}` }))
  expect(list.length).toBe(61)
  expect(list[0]!.id).toBe('main')
  expect(list.at(-1)!.label).toBe('n79')
})

test('tasks keep what they wait for', () => {
  let t = withTask([], 'TaskCreate', {}, { task: { id: '1', subject: 'Bauen' } })
  t = withTask(t, 'TaskCreate', {}, { task: { id: '2', subject: 'Testen' } })
  t = withTask(t, 'TaskUpdate', { taskId: '2', addBlockedBy: ['1'] }, {})
  t = withTask(t, 'TaskUpdate', { taskId: '1', status: 'in_progress' }, {})
  expect(t.map(x => [x.id, x.state, x.waits.join()])).toEqual([['1', 'run', ''], ['2', 'open', '1']])
  expect(withTask(t, 'TaskUpdate', { taskId: '1', status: 'deleted' }, {}).length).toBe(1)
})

test('paths and tools read well', () => {
  expect(rel('C:\\Users\\A\\proj', 'c:/users/a/proj/src/x.ts')).toBe('src/x.ts')
  expect(rel('C:/a', 'D:/b/x.ts')).toBe('D:/b/x.ts')
  expect(middle('abcdefghij', 5)).toBe('ab…ij')
  expect(['äöü', '✦ x', '📁', '⚡', 'é', '日本'].map(cells)).toEqual([3, 3, 2, 2, 1, 4])
  expect(describeTool('Bash', { command: 'npm test' })).toEqual({ icon: '❯', verb: 'Befehl', target: 'npm test' })
  expect(describeTool('mcp__claude_ai_Gmail__create_draft', {}).verb).toBe('claude ai Gmail')
})

// The kit's $ has no state noun: a test hears each write of it instead.
test('a write marks its file as live, then as made', async ($, on) => {
  const live: string[] = [], made: unknown[] = []
  on('state.set', { plugin: 'shellaris', key: 'live' }, (_, e, next) => { live.push(JSON.stringify(e.value.value)); return next(e) })
  on('state.set', { plugin: 'shellaris', key: 'touched' }, (_, e, next) => { made.push(e.value.value.map(t => [t.path, t.kind, t.plus, t.minus])); return next(e) })
  on('tool.call', () => ({ result: { type: 'create', filePath: 'x.ts', content: 'a\nb\n', structuredPatch: [], originalFile: null } }))
  await $.tool.call({ tool: 'Write', file_path: 'C:\\p\\x.ts', content: 'a\nb\n' })
  expect(live[0]).toContain('C:/p/x.ts')
  expect(live.at(-1)).toBe('[]')
  expect(made).toEqual([[['C:/p/x.ts', 'new', 2, 0]]])
})

test('an agent appears under its parent and ends', async ($, on) => {
  let list: unknown[] = []
  on('state.set', { plugin: 'shellaris', key: 'agents' }, (_, e, next) => { list = e.value.value.map(a => [a.id, a.label, a.parent, a.state]); return next(e) })
  on('agent.spawn', () => ({ model: 'm', agentId: 'a1' }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  await $.agent.spawn({ prompt: 'x', description: 'Tests lesen', subagentType: 'Explore', tool_use_id: 'u', provider: { plugin: 'engine', tier: 'core' }, parentModel: 'm', background: true, fork: false })
  await $.turn.start({ text: 'x', turnId: 't', agentId: 'a1' })
  expect(list).toEqual([['main', 'Claude', undefined, 'done'], ['a1', 'Tests lesen', 'main', 'run']])
})
