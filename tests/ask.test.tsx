import { expect, mock, test } from 'claude-code/testing'

import { answersOf, cardsFor, rowsOf, stops } from '../hooks/ask'
import { speak } from '../hooks/i18n'

// The texts are looked for in German, the longest of the six languages.
speak('de')

const ONE = { question: 'Welche Farbe?', header: 'Farbe', multiSelect: false, options: [{ label: 'Blau', description: 'ruhig' }, { label: 'Rot', description: 'laut' }] }
const MANY = { question: 'Was noch?', header: 'Extras', multiSelect: true, options: [{ label: 'Ton', description: '' }, { label: 'Licht', description: '' }, { label: 'Duft', description: '' }] }
const BAND = { plugin: 'shellaris', surface: 'terminal', component: 'AbovePrompt', requestId: 'above-prompt', props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 16, bodyColumns: 100, scroll: { offset: 0, bodyRows: 15 }, view: {} } } as const

test('only questions the cards know are taken', () => {
  expect(cardsFor([ONE])?.[0]?.options.length).toBe(2)
  expect(cardsFor([{ ...ONE, options: [{ label: 'A', description: '', preview: 'x' }] }])).toBeUndefined()
  expect(cardsFor([{ ...ONE, kind: 'number' }])).toBeUndefined()
  expect(cardsFor([])).toBeUndefined()
})

test('answers read as the tool writes them', () => {
  expect(answersOf([ONE, MANY], [['Rot'], ['Ton', 'Duft']])).toEqual({ 'Welche Farbe?': 'Rot', 'Was noch?': 'Ton, Duft' })
})

test('the arrows reach every stop', () => {
  const at = (step: number) => stops({ id: 'x', questions: [ONE, MANY], step, index: 0, chosen: [[]] })
  expect([at(0), at(1)]).toEqual([[0, 1], [-1, 0, 1, 2, 3]])
})

test('rows are counted as they wrap', () => {
  expect([rowsOf('ab cd', 5), rowsOf('ab cd', 4), rowsOf('abcdefghij', 4), rowsOf('', 4)]).toEqual([1, 2, 3, 1])
})

// The kit raises no ui.key, so the arrow keys are checked in the real CLI; here the cards are clicked.
test('two questions give two answers, several choices are joined', async ($, on) => {
  on('session.surfaces', () => ({ value: ['terminal'] }))
  on('session.info', () => ({ value: { transcriptPath: '' } }))
  // Stands for the engine running our own waiting tool, one short slice after the other.
  const clock = mock.clock(on)
  on('tool.call', { tool: 'mcp__shellaris__karten' }, async () => { await clock.advance(1); return { result: {} } })
  const asked = $.tool.call({ tool: 'AskUserQuestion', questions: [ONE, MANY] })
  const ui = await $.ui.mount(BAND)
  // The question shows a moment after the band itself.
  for (let i = 0; i < 200 && (await ui.find({ key: 'antwort:1' })) === undefined; i++) await clock.advance(1)
  expect(await ui.find({ type: 'Text', text: /Question 1 of 2/ })).toBeDefined()
  await ui.press({ key: 'antwort:1' })
  expect(await ui.find({ type: 'Text', text: /Question 2 of 2/ })).toBeDefined()
  await ui.press({ key: 'zurueck' })
  await ui.press({ key: 'antwort:0' })
  await ui.press({ key: 'antwort:2' })
  await ui.press({ key: 'antwort:0' })
  await ui.press({ key: 'fertig' })
  expect((await asked).result).toEqual({ questions: [ONE, MANY], answers: { 'Welche Farbe?': 'Blau', 'Was noch?': 'Ton, Duft' } })
  await ui.unmount()
})

test('with a phone attached the engine asks itself, so the question shows there too', async ($, on) => {
  let byEngine = 0
  on('session.surfaces', () => ({ value: ['terminal', 'mobile'] }))
  on('session.info', () => ({ value: { transcriptPath: '' } }))
  on('tool.call', () => { byEngine++; return { result: { questions: [], answers: {} } } })
  await $.tool.call({ tool: 'AskUserQuestion', questions: [ONE] })
  expect(byEngine).toBe(1)
})

test('no model is offered the tool that waits', async $ => {
  expect(await $.tool.offer({ tool: 'mcp__shellaris__karten', provider: { plugin: 'shellaris', tier: 'user' }, for: 'list' })).toEqual({ isOffered: false })
})
