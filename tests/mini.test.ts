import { expect, test } from 'claude-code/testing'

import type { Neuron } from '../hooks/brain-shape'
import { said } from '../hooks/mini'
import { draw, live, net, step } from '../hooks/net-shape'
import { THEMES } from '../hooks/settings'
import type { AgentNode } from '../types'
import { speak } from '../hooks/i18n'

// The texts are looked for in German, the longest of the six languages.
speak('de')

const agent = (id: string, more: Partial<AgentNode> = {}): AgentNode => ({ id, label: id === 'main' ? 'Claude' : `Arbeit ${id}`, type: '', state: 'run', start: 1, tokens: 0, calls: 0, ...(id === 'main' ? {} : { parent: 'main' }), ...more })
const file = (path: string, plus: number, minus: number) => ({ path, kind: 'edit' as const, plus, minus, at: 1 })

test('the words of the mini: who works, whoever writes first, at most four lines', () => {
  expect(said([agent('main', { doing: 'Liest: a.ts' })], [], []).map(l => [l.name, l.note])).toEqual([['Claude', 'Liest: a.ts']])
  expect(said([agent('main'), agent('a')], [], [])).toEqual([{ icon: '◐', name: '1 Arbeit a', note: 'denkt nach' }])
  const many = said([agent('main'), ...['a', 'b', 'c', 'd', 'e', 'f'].map(id => agent(id))], [{ id: 'x', path: 'C:/p/src/neu.ts', agent: 'e' }], [])
  expect([many.length, many[0]!.name, many[0]!.note, many[3]!.note]).toEqual([4, '5 Arbeit e', 'neu.ts', 'und 3 weitere'])
  expect(said([agent('main'), agent('a')], [{ id: 'x', path: 'neu.ts' }], [])[0]).toEqual({ icon: '✎', name: 'Claude', note: 'neu.ts' })
})

test('when all is calm the mini names the last two files changed, the newest first', () => {
  const rest = [agent('main', { state: 'done' }), agent('a', { state: 'done' })]
  expect(said(rest, [], [])).toEqual([])
  expect(said(rest, [], [file('a.ts', 1, 1), file('p/b.ts', 2, 0), file('p/c.ts', 0, 3)])).toEqual([{ icon: '✎', name: 'c.ts', note: '', minus: '−3' }, { icon: '✎', name: 'b.ts', note: '', plus: '+2' }])
})

test('the small network has numbers but no names, and a crowd not even those; Claude is light without a sign', () => {
  const words = (many: number, isMini: boolean) => {
    const crew: Neuron[] = Array.from({ length: many + 1 }, (_, i) => ({ id: `a${i}`, n: i, name: i === 0 ? 'Claude' : `Agent ${i}`, state: 'run', isTool: false, doing: '', ...(i === 0 ? {} : { parent: 'a0' }) }))
    const shape = net('galaxie', 34, 14, isMini), v = live(shape)
    step(shape, v, crew, 0, true)
    return draw(shape, v, crew, THEMES.mono!, null, null).flat().map(r => r.text).join('').replace(/[\u2800-\u28ff ]+/g, ' ').trim()
  }
  expect(words(0, true)).toBe('')
  expect(words(1, true)).toBe('1')
  expect(words(30, true)).toBe('')
  expect(words(0, false)).toBe('Claude')
})
