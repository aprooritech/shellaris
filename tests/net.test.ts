import { expect, test } from 'claude-code/testing'

import { backdrop } from '../hooks/background-view'
import type { Neuron } from '../hooks/brain-shape'
import { draw, homes, live, mix, net, ramp, step } from '../hooks/net-shape'
import { THEMES } from '../hooks/settings'
import { cells } from '../hooks/ui'
import { speak } from '../hooks/i18n'

// The texts are looked for in German, the longest of the six languages.
speak('de')

const C = THEMES.neon!
const crew = (n: number): Neuron[] => Array.from({ length: n }, (_, i) => ({ id: `a${i}`, n: i, name: i === 0 ? 'Claude' : `Agent Nummer ${i}`, state: 'run' as const, isTool: i % 2 === 1, doing: '', ...(i === 0 ? {} : { parent: i % 5 === 4 ? `a${i - 1}` : 'a0' }) }))
const text = (rows: { text: string }[][]) => rows.map(r => r.map(x => x.text).join('')).join('\n')

test('colours mix, and the ramp ends in the failure key', () => {
  expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
  expect(ramp(C).length).toBe(26)
  expect(ramp(C)[24]).toBe(C.glow)
  expect(ramp(C)[25]).toBe('error')
})

test('on the sphere everyone has a height of its own, away from the middle', () => {
  const at = [...homes('kugel', crew(9)).values()].slice(1).map(h => h.y)
  expect(new Set(at).size).toBe(8)
  expect(at.every(y => Math.abs(y) > 0.2 && Math.abs(y) < 0.95)).toBe(true)
})

for (const style of ['kugel', 'galaxie'] as const) test(`${style}: rows never grow wider than the picture, from nobody to sixty`, () => {
  for (const [cols, rows] of [[12, 5], [46, 19], [110, 45]] as const) for (const n of [0, 1, 2, 8, 61]) {
    const shape = net(style, cols, rows), v = live(shape), agents = crew(n).map((a, i) => (i % 2 ? { ...a, name: '检查登录代码' } : a))
    for (let i = 0; i < 30; i++) step(shape, v, agents, 1)
    const picture = draw(shape, v, agents, C, 'a1', 'a2')
    expect(picture.length).toBe(rows)
    expect(picture.every(r => r.reduce((s, x) => s + cells(x.text), 0) <= cols)).toBe(true)
    if (n === 8 && cols === 110) for (let i = 1; i < 8; i++) expect(text(picture).includes(`${i}`)).toBe(true)
  }
})

test('who finishes sends its result home and a wave over the sphere, then keeps its sign', () => {
  const shape = net('kugel', 110, 45), v = live(shape), agents = crew(3), sum = () => v.heat.reduce((s, h) => s + h, 0)
  for (let i = 0; i < 40; i++) { step(shape, v, agents, 1); draw(shape, v, agents, C, null, null) }
  const after = agents.map(a => (a.id === 'a1' ? { ...a, state: 'done' as const, isTool: false } : a.id === 'a2' ? { ...a, state: 'fail' as const } : a))
  step(shape, v, after, 1)
  expect(v.waves.length).toBe(2)
  expect(v.bodies.get('a1')!.back).toBe(1)
  for (let i = 0; i < 12; i++) step(shape, v, after, 1)
  expect(sum() > 20).toBe(true)
  for (let i = 0; i < 60; i++) step(shape, v, after, 1)
  expect(v.waves.length).toBe(0)
  const seen = text(draw(shape, v, after, C, null, null))
  expect(seen.includes('1✓')).toBe(true)
  expect(seen.includes('2✗')).toBe(true)
})

test('standing still, everyone is in place at once and nothing changes', () => {
  const shape = net('kugel', 80, 30), v = live(shape), agents = crew(5)
  const frame = () => { step(shape, v, agents, 0, true); return JSON.stringify(draw(shape, v, agents, C, null, null)) }
  const first = frame()
  expect(frame()).toBe(first)
  expect(first.includes('Agent Nummer 3')).toBe(true)
})

test('backgrounds fit the window, move, and are the same for the same moment', () => {
  for (const style of ['sterne', 'matrix', 'wellen', 'schnee', 'regen', 'glut', 'licht', 'faden', 'raster'] as const) {
    const at = (t: number) => backdrop(style, 90, 40, t, C)
    expect(at(20).length).toBe(40)
    expect(at(20).every(r => r.reduce((s, x) => s + x.text.length, 0) <= 90)).toBe(true)
    expect(JSON.stringify(at(20))).toBe(JSON.stringify(at(20)))
    expect(JSON.stringify(at(20)) === JSON.stringify(at(25))).toBe(false)
    // A sign without a colour of its own would flash in the terminal's white; the smallest window must not break either.
    for (let t = 20; t < 40; t += 0.7) expect(at(t).flat().filter(x => x.ink === undefined && x.text.trim() !== '')).toEqual([])
    expect(backdrop(style, 1, 1, 20, C).length).toBe(1)
  }
})
