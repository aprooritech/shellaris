import { expect, test } from 'claude-code/testing'

import { openFrom, savedFrom, vor, wtArgs } from '../hooks/chats'
import { speak } from '../hooks/i18n'

// The texts are looked for in German, the longest of the six languages.
speak('de')

test('a running chat is read from its record, anything else is left out', () => {
  expect(openFrom('{"sessionId":"a","cwd":"C:\\\\p","kind":"interactive","status":"busy","name":"Bau","updatedAt":5}')).toEqual({ id: 'a', name: 'Bau', cwd: 'C:\\p', status: 'busy', at: 5 })
  expect(openFrom('{"sessionId":"a-b","cwd":"C:\\\\p","kind":"bg","status":"idle","name":"a","jobId":"a"}')).toEqual({ id: 'a-b', name: 'p', cwd: 'C:\\p', status: 'idle', at: 0, job: 'a' })
  expect(openFrom('{"sessionId":"a","cwd":"C:\\\\p","kind":"print"}')).toBeUndefined()
  expect(openFrom('{"sess')).toBeUndefined()
})

test('the title is the name someone gave, else Claude\'s, else the last prompt', () => {
  const rows = ['ut":"half a line"}', '{"type":"user","cwd":"C:\\\\p","message":{}}', '{"type":"last-prompt","lastPrompt":"mach  das"}', '{"type":"ai-title","aiTitle":"Alt"}', '{"type":"ai-title","aiTitle":"Neu"}']
  expect(savedFrom(rows.join('\n'))).toEqual({ title: 'Neu', cwd: 'C:\\p' })
  expect(savedFrom([...rows, '{"type":"custom-title","customTitle":"Meiner"}'].join('\n'))?.title).toBe('Meiner')
  expect(savedFrom(rows.slice(0, 3).join('\n'))?.title).toBe('mach das')
  expect(savedFrom('{"type":"mode","mode":"auto"}')).toBeUndefined()
})

test('times read as people say them', () => {
  expect([20_000, 5 * 60_000, 3 * 3_600_000, 30 * 3_600_000, 72 * 3_600_000].map(vor)).toEqual(['gerade eben', 'vor 5 min', 'vor 3 h', 'gestern', 'vor 3 Tagen'])
})

test('Windows Terminal gets a split it cannot misread', () => {
  expect(wtArgs('rechts', 'C:\\a b', ['c.exe'])).toEqual(['wt', '-w', '0', 'split-pane', '-V', '-d', 'C:\\a b', 'c.exe'])
  expect(wtArgs('unten', 'C:\\x;y', ['c.exe', '--resume', 'id'])).toEqual(['wt', '-w', '0', 'split-pane', '-H', '-d', 'C:\\x\\;y', 'c.exe', '--resume', 'id'])
  expect(wtArgs('tab', 'D:\\', ['c.exe'])).toEqual(['wt', '-w', '0', 'new-tab', '-d', 'D:\\.', 'c.exe'])
})
