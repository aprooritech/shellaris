import { expect, test } from 'claude-code/testing'

import { quoted } from '../hooks/chats'
import { DEFAULTS, merged, THEMES } from '../hooks/settings'
import { fensterOf, withFenster } from '../hooks/window'
import { speak } from '../hooks/i18n'

// The texts are looked for in German, the longest of the six languages.
speak('de')

const RAW = '{\n    "$help": "https://aka.ms/x", // Hilfe { "defaults"\n    "actions": [{ "defaults": 1 }],\n    "profiles": \n    {\n        "defaults": {},\n        "list": [ { "name": "a}\\"b", "defaults": 2 } ]\n    },\n    "defaults": 3\n}\n'

test('only the window settings change, every other character stays', () => {
  const next = withFenster(RAW, { opacity: 80, useAcrylic: true })!
  expect(fensterOf(next)).toEqual({ opacity: 80, useAcrylic: true })
  expect(next.replace(/"defaults": \{[^}]*\}/, '"defaults": {}')).toBe(RAW)
  const back = withFenster(next, { opacity: undefined, useAcrylic: undefined })!
  expect(back).toBe(RAW)
})

test('what someone set themselves stays, a missing block is made, the unknown is left alone', () => {
  const own = RAW.replace('"defaults": {},', '"defaults": { "font": { "face": "X" }, /* meins */ "opacity": 90, },')
  expect(fensterOf(withFenster(own, { opacity: 70 })!)).toEqual({ font: { face: 'X' }, opacity: 70 } as never)
  const none = '{ "profiles": { "list": [] } }'
  expect(JSON.parse(withFenster(none, { opacity: 70 })!).profiles).toEqual({ defaults: { opacity: 70 }, list: [] })
  // A byte order mark, a comma inside a text, and what is not safe to touch.
  expect(fensterOf(withFenster('\uFEFF{"profiles":{"defaults":{"tabTitle":"[a,]"}}}', { opacity: 70 })!.slice(1))).toEqual({ tabTitle: '[a,]', opacity: 70 } as never)
  expect([withFenster('{"profiles":{"defaults":null}}', { opacity: 1 }), withFenster('{ /* offen\n "profiles": { "defaults": {} } }', { opacity: 1 })]).toEqual([undefined, undefined])
  expect([withFenster('{}', { opacity: 1 }), withFenster('{ "profiles": [ ] }', { opacity: 1 }), withFenster('kaputt', { opacity: 1 })]).toEqual([undefined, undefined, undefined])
})

test('stored settings are taken field by field', () => {
  expect(merged(undefined)).toEqual(DEFAULTS)
  expect(merged({ thema: 'neon', sprache: 'fr', leiste: 'ja', alt: 1, bilder: false })).toEqual({ ...DEFAULTS, thema: 'neon', sprache: 'fr', bilder: false })
  // New ones start in English; whoever used the mod before it had languages keeps German.
  expect([merged(undefined).sprache, merged({ thema: 'mono' }).sprache]).toEqual(['en', 'de'])
  for (const t of Object.values(THEMES)) for (const [k, v] of Object.entries(t)) if (k !== 'name') expect(v).toMatch(/^#[0-9a-f]{6}$/)
})

test('every theme can be read, on the ground and on the pills', () => {
  const light = (hex: string) => [1, 3, 5].reduce((sum, i, n) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return sum + [0.2126, 0.7152, 0.0722][n]! * (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) }, 0)
  const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const bad: string[] = []
  for (const [id, t] of Object.entries(THEMES)) {
    for (const ink of ['text', 'soft', 'dim', 'link', 'accent'] as const) for (const ground of ['surface', 'raised'] as const) if (contrast(t[ink], t[ground]) < 4.5) bad.push(`${id}: ${ink} auf ${ground}`)
    for (const ground of ['accent', 'accent2'] as const) if (contrast(t.on, t[ground]) < 4.5) bad.push(`${id}: on auf ${ground}`)
    // Pills also stand on Claude Code's own grey: lighter than it, or of another hue.
    const parts = [1, 3, 5].map(i => parseInt(t.raised.slice(i, i + 2), 16))
    if (contrast(t.raised, '#262626') < 1.12 && Math.max(...parts) - Math.min(...parts) < 16) bad.push(`${id}: raised`)
    // Each theme's pill in the settings wears its own accent, whatever theme is in force.
    for (const [other, o] of Object.entries(THEMES)) if (contrast(t.accent, o.raised) < 4.5) bad.push(`${id}: Knopf in ${other}`)
  }
  expect(bad).toEqual([])
})

const PANE = { plugin: 'shellaris', surface: 'terminal', component: 'Pane', requestId: 'shellaris', props: { title: 'x', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } } as const

test('a folder name reaches both shells as it is', () => {
  expect(['C:\\a b', 'C:\\geld$(echo x)', "C:\\Peter's", 'rechts', "C:\\Peter's $HOME"].map(quoted)).toEqual(["'C:\\a b'", "'C:\\geld$(echo x)'", '"C:\\Peter\'s"', 'rechts', undefined])
})

test('where the mod may start nothing the command waits in the prompt box, never over a text of the person\'s', async ($, on) => {
  const filled: { text: string; cursor?: number }[] = []
  let draft = ''
  on('session.info', () => ({ value: { transcriptPath: '', platform: 'windows' } }))
  on('session.id', () => ({ value: 'ich' }))
  on('session.cwd', () => ({ value: 'C:\\Users\\mein name' }))
  on('session.root', () => ({ value: 'C:\\Users\\mein name' }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1 }, rateLimits: [] } }))
  on('env.get', (_, e) => ({ value: e.name === 'USERPROFILE' ? 'C:\\Users\\ich' : undefined }))
  on('fs.list', () => ({ value: [] }))
  on('fs.exists', (_, e) => ({ value: e.path.endsWith('claude.exe') }))
  on('process.run', () => ({ deny: 'folder not trusted' }))
  on('prompt.read', () => ({ value: { text: draft, cursor: 0 } }))
  on('prompt.fill', (_, e) => { filled.push({ text: e.text, cursor: e.cursor }); return { isFilled: true, text: e.text, cursor: 0 } })
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'tab:chats' })
  draft = 'halb fertig'
  await ui.press({ key: 'chat:rechts' })
  expect(filled).toEqual([])
  draft = ''
  await ui.press({ key: 'chat:rechts' })
  expect(filled).toEqual([{ text: "wt -w 0 split-pane -V -d 'C:\\Users\\mein name' 'C:\\Users\\ich\\.local\\bin\\claude.exe'", cursor: 0 }])
  await ui.unmount()
})
