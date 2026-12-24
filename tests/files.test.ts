import { expect, test } from 'claude-code/testing'

import { depthOf, family } from '../hooks/brain'
import { above, diffOf, kindOf } from '../hooks/files'
import type { AgentNode } from '../types'
import { speak } from '../hooks/i18n'

// The texts are looked for in German, the longest of the six languages.
speak('de')

test('the way to a file', () => {
  expect(above('src/a/b.ts')).toEqual(['src', 'src/a'])
  expect(above('b.ts')).toEqual([])
  expect([kindOf('A.TSX').icon, kindOf('x.css').icon, kindOf('LICENSE').icon]).toEqual(['◇', '#', '▪'])
})

test('hunks become a diff', () => {
  expect(diffOf([{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 2, lines: [' a', '+b', '\\ No newline at end of file'] }])).toBe('@@ -1,1 +1,2 @@\n a\n+b')
})

const a = (id: string, parent: string | undefined, state: AgentNode['state'], end = 0): AgentNode => ({ id, label: id, type: 'x', parent, state, start: 1, end, tokens: 0, calls: 0 })

test('the family tree keeps the running ones and whoever started them', () => {
  const old = Array.from({ length: 30 }, (_, i) => a(`alt${i}`, 'main', 'done', i + 1))
  const { rows, hidden } = family([a('main', undefined, 'run'), ...old, a('chef', 'main', 'done', 1), a('kind', 'chef', 'run')])
  expect(rows[0]!.agent.id).toBe('main')
  const chef = rows.findIndex(r => r.agent.id === 'chef')
  expect([rows[chef + 1]!.agent.id, rows[chef + 1]!.depth, rows[chef]!.waits]).toEqual(['kind', 2, 1])
  expect(rows.length + hidden).toBe(33)
  expect(rows.some(r => r.agent.id === 'alt29')).toBe(true)
})

test('an orphan hangs on main, a circle of parents ends', () => {
  expect(family([a('main', undefined, 'done'), a('x', 'weg', 'run')]).rows.map(r => r.agent.id)).toEqual(['main', 'x'])
  expect(family([a('main', undefined, 'done'), a('x', 'y', 'run'), a('y', 'x', 'run')]).rows.length).toBe(1)
})

test('tasks stand as deep as what they wait for, a circle ends', () => {
  const t = (id: string, waits: string[]) => ({ id, title: id, state: 'open' as const, waits })
  const all = [t('1', []), t('2', ['1']), t('3', ['1', '2'])], ring = [t('1', ['2']), t('2', ['1'])]
  expect(all.map(x => depthOf(x, all))).toEqual([0, 1, 2])
  expect(depthOf(ring[0]!, ring)).toBe(1)
})
