import { expect, test } from 'claude-code/testing'

import { named, toolsOf } from '../hooks/connectors'
import { decimal, LANGUAGES, many, speak, t } from '../hooks/i18n'
import type { Language } from '../hooks/i18n'
import { cells } from '../hooks/ui'
import { WORDS } from '../hooks/words'

test('every text is there in every language, with the same places for values', () => {
  const holes = (text: string) => (text.match(/\{\d\}/g) ?? []).sort().join()
  const bad = Object.entries(WORDS).filter(([en, all]) => all.length !== Object.keys(LANGUAGES).length - 1 || all.some(x => x.trim() === '' || holes(x) !== holes(en)))
  expect(bad.map(([en]) => en)).toEqual([])
})

test('texts, counts and numbers follow the chosen language, and what is unknown stays as it is', () => {
  const said = (Object.keys(LANGUAGES) as Language[]).map(l => { speak(l); return [t('New chat'), many(1, '{0} file read', '{0} files read'), many(3, '{0} file read', '{0} files read'), decimal(1.25, 2)] })
  speak('en')
  expect(said[0]).toEqual(['New chat', '1 file read', '3 files read', '1.25'])
  expect(said[1]).toEqual(['Neuer Chat', '1 Datei gelesen', '3 Dateien gelesen', '1,25'])
  expect(said[2]![0]).toBe('Nuevo chat')
  expect([t('Not in the list {0}', 5), cells('新对话')]).toEqual(['Not in the list 5', 6])
})

test('a connector goes by the name a person knows, with the tools that are its own', () => {
  expect(['claude.ai Google Drive', 'claude-artifacts', 'plugin:playwright:playwright', 'plugin:claude-platform:docs', 'plugin:chrome-devtools-mcp:chrome-devtools', 'my-server'].map(named)).toEqual([
    { name: 'Google Drive', group: 'claude' }, { name: 'Artifacts', group: 'claude' }, { name: 'playwright', group: 'plugins' }, { name: 'claude-platform · docs', group: 'plugins' }, { name: 'chrome-devtools', group: 'plugins' }, { name: 'my-server', group: 'own' },
  ])
  expect(toolsOf('claude.ai Google Drive', ['Read', 'mcp__claude_ai_Google_Drive__search_files', 'mcp__claude_ai_Google__x'])).toEqual(['search files'])
  // One name may begin another.
  expect([toolsOf('a', ['mcp__a__x', 'mcp__a__b__y'], ['a', 'a__b']), toolsOf('a__b', ['mcp__a__x', 'mcp__a__b__y'], ['a', 'a__b'])]).toEqual([['x'], ['y']])
})
