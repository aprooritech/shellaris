import { expect, test } from 'claude-code/testing'

import { cloud, move, paint, place } from '../hooks/brain-shape'
import { follower, outputIn, rowsIn, typedIn } from '../hooks/typed'
import type { Added } from '../hooks/typed'
import type { Life, Neuron } from '../hooks/brain-shape'
import { verdict } from '../hooks/draw'
import { drawFlow, parseFlow } from '../hooks/flow'
import { blocks, cellsOf, columnsFor, entriesOf, inline, mend, pieces, plainOf, wrap } from '../hooks/md'
import { halfBlocks } from '../hooks/picture'
import { star } from '../hooks/start'
import { cells } from '../hooks/ui'
import { firstOf, printed, summary } from '../hooks/werk'
import { speak } from '../hooks/i18n'

// The texts are looked for in German, the longest of the six languages.
speak('de')

const kinds = (t: string) => blocks(t).map(b => b.kind).join(' ')

test('a reply falls into its parts', () => {
  expect(kinds('# A\ntext\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] ok\n- [ ] nö\n\n> Zitat\n\n```js\nx\n```\n---\n![b](a b.png)')).toBe('head text table todo quote code rule image')
  expect(blocks('> [!TIP]\n> gut')[0]).toEqual({ kind: 'quote', type: 'TIP', text: 'gut' })
})

test('what only looks like something stays text, word for word', () => {
  for (const t of ['a | b\nkein Strich', 'Titel\n---', '![x](https://a.de/b.png)', '- a\n  - b\n\n1. c', 'x < y > z', '#kein Titel'])
    expect(blocks(t)).toEqual([{ kind: 'text', text: t }])
})

test('an open fence takes the rest, a longer one holds a shorter one', () => {
  expect(blocks('```js\na\nb')).toEqual([{ kind: 'code', lang: 'js', source: 'a\nb' }])
  expect(blocks('````md\n```js\nx\n```\n````')).toEqual([{ kind: 'code', lang: 'md', source: '```js\nx\n```' }])
})

test('table cells keep their pipes', () => {
  expect(cellsOf('| `a|b` | c \\| d |')).toEqual(['`a|b`', 'c | d'])
  const [t] = blocks('| a | b |\n|:-:|--:|\n| 1 |\n| 1 | 2 | 3 |')
  expect(t).toEqual({ kind: 'table', align: ['center', 'right'], rows: [['a', 'b'], ['1', ''], ['1', '2 | 3']] })
})

test('marks inside a line', () => {
  expect(inline('a **b `c`** _d_ snake_case_x 2*3*4 [e](https://f.de)')).toEqual([{ text: 'a ' }, { text: 'b ', bold: true }, { text: 'c', code: true, bold: true }, { text: ' ' }, { text: 'd', italic: true }, { text: ' snake_case_x 2*3*4 ' }, { text: 'e', href: 'https://f.de' }])
})

test('wrapped lines never pass their width and lose no letter', () => {
  const text = 'Ein **ziemlich langer** Satz mit Donaudampfschifffahrtsgesellschaft und 日本語 am Ende'
  for (const w of [3, 7, 12, 40]) {
    const lines = wrap(inline(text), w)
    expect(Math.max(...lines.map(l => cells(plainOf(l)))) <= w).toBe(true)
    expect(lines.map(plainOf).join('').replace(/ /g, '')).toBe(plainOf(inline(text)).replace(/ /g, ''))
  }
})

test('columns give way fairly', () => {
  expect(columnsFor([10, 60], [5, 8], 40)).toEqual([10, 30])
  expect(columnsFor([10, 60], [10, 50], 40)!.reduce((a, b) => a + b)).toBe(40)
  expect(columnsFor([9, 9, 9], [1, 1, 1], 8)).toBeUndefined()
})

test('numbers as people write them', () => {
  expect(entriesOf('Titel\nA: 1.234,5 €\nB: 12,5 %\nC: 1.200\nD: -3')!.entries.map(x => x.value)).toEqual([1234.5, 12.5, 1200, -3])
  expect(entriesOf('A: 1\nkeine Zahl')).toBeUndefined()
  expect([verdict('Ja')?.icon, verdict('✗')?.word, verdict('vielleicht')]).toEqual(['✓', '', undefined])
})

test('flowcharts fit their width or are refused', () => {
  const f = parseFlow('flowchart TD\n A[Start hier] --> B{Weiter?}\n B -->|ja| C & D\n B -- nein --> A\n C -.-> E((Ende))\n D ==> E')!
  expect([f.nodes.size, f.edges.length, f.nodes.get('B')!.isChoice, f.edges[1]!.label, f.edges[4]!.isDotted]).toEqual([5, 6, true, 'ja', true])
  for (const w of [30, 60, 100]) {
    const p = drawFlow(f, w)!
    expect(Math.max(...p.rows.map(r => cells(r.map(x => x.text).join('')))) <= w).toBe(true)
    expect(p.rows.map(r => r.map(x => x.text).join('')).join('\n')).toContain('Ende')
    expect(p.back).toEqual(['↺ Weiter? → Start hier: nein'])
  }
  expect(drawFlow(f, 8)).toBeUndefined()
  expect(parseFlow('sequenceDiagram\n A->>B: x')).toBeUndefined()
})

test('pixels become half blocks, clear ones stay the ground', () => {
  const px = new Uint8Array([0, 0, 255, 255, 0, 0, 0, 0, 255, 0, 0, 255, 0, 255, 0, 255])
  const { cells: data, columns, rows } = halfBlocks(px, 2, 2)
  expect([columns, rows]).toEqual([2, 1])
  expect(data.length > 0).toBe(true)
})

test('the brain gives every agent a place and settles when all are done', () => {
  const agents: Neuron[] = Array.from({ length: 61 }, (_, i) => ({ id: `a${i}`, n: i, name: `Agent ${i}`, state: 'run' as const, isTool: false, doing: '', ...(i === 0 ? {} : { parent: i % 5 === 4 ? `a${i - 1}` : 'a0' }) }))
  for (const [cols, rows] of [[48, 20], [110, 46], [14, 7]] as const) {
    const c = cloud(cols, rows), plan = place(agents, c, 14), lives = new Map<string, Life>()
    expect(plan.spots.size).toBe(61)
    expect(move(agents, plan, lives, c.scale)).toBe(true)
    const frame = paint(c, plan, agents, lives, 3, 'a1', null).runs()
    expect(frame.length).toBe(rows)
    expect(frame.every(r => r.reduce((n, x) => n + [...x.text].length, 0) === cols)).toBe(true)
    const calm = agents.map(a => ({ ...a, state: 'done' as const }))
    let n = 0
    while (move(calm, plan, lives, c.scale) && n < 2000) n++
    expect(n < 2000).toBe(true)
  }
})

test('paragraphs and lists keep every word, what is unknown stays markdown', () => {
  expect(pieces('Eins\nzwei\n- a\n  weiter\n\n  Absatz\n  - b\n10. c')).toEqual([
    { kind: 'lines', text: 'Eins\nzwei' },
    { kind: 'list', items: [{ depth: 0, mark: '•', text: 'a weiter' }, { depth: 0, mark: '', text: 'Absatz' }, { depth: 1, mark: '•', text: 'b' }, { depth: 0, mark: '10.', text: 'c' }] },
  ])
  for (const t of ['Titel\n===', '    x = 1', 'a[^1]\n\n[^1]: b', '<details>\nx\n</details>', '[a]: https://b.de']) expect(pieces(t)).toEqual([{ kind: 'raw', text: t }])
})

test('files and bare links stand out', () => {
  expect(inline('src/a.ts, Node.js und https://b.de/c.')).toEqual([{ text: 'src/a.ts', file: true }, { text: ', Node.js und ' }, { text: 'https://b.de/c', href: 'https://b.de/c' }, { text: '.' }])
})

test('half-written marks are closed', () => {
  expect(['a **fe', 'a **fett*', 'a `co', 'a [Do', 'a [Doku](https://x', 'x\n-', '```ts\na **b', '**a** b', 'a * b'].map(mend)).toEqual(['a **fe**', 'a **fett**', 'a `co`', 'a Do', 'a Doku', 'x\n', '```ts\na **b', '**a** b', 'a * b'])
})

test('a patch cut short still adds up', () => {
  const { hunks, rest } = firstOf([{ oldStart: 1, oldLines: 3, newStart: 1, newLines: 3, lines: [' a', '-b', '+c', ' d'] }, { oldStart: 9, oldLines: 1, newStart: 9, newLines: 1, lines: ['-x', '+y'] }], 3)
  expect([hunks.length, hunks[0]!.oldLines, hunks[0]!.newLines, rest]).toEqual([1, 2, 2, 3])
})

test('output without its colours, progress bars at their last state', () => {
  expect(printed('\n\x1b[31mrot\x1b[0m\r\n10 %\r100 %\n\n')).toBe('rot\n100 %')
  expect(summary(['Read', 'Read', 'Bash', 'Foo'])).toBe('2 Dateien gelesen · 1 Befehl · 1 Werkzeug')
  expect(star().length).toBe(7)
})

test('a reply is one card, its copy button gives the words back', async ($, on) => {
  let copied = ''
  on('ui.copy', (_, e) => { copied = e.text; return { value: { isCopied: true } } as never })
  on('ui.toast', () => ({ value: undefined }) as never)
  const text = '# Titel\n\nDer **Text** mit `a.ts`.\n\n- eins\n- zwei'
  const ui = await $.ui.mount({ plugin: 'shellaris', surface: 'terminal', component: 'AssistantMessage', requestId: 'm', props: { text, isFirstOfReply: true }, viewport: { columns: 60, rows: 30 } } as never)
  for (const word of ['Titel', 'Text', 'a.ts', 'eins', 'zwei']) expect(await ui.find({ type: 'Text', text: new RegExp(word) })).toBeDefined()
  await ui.press((await ui.find({ type: 'Button', text: /Copy/ }))! as never)
  expect(copied).toBe(text)
  await ui.unmount()
})

test('the stream passes untouched and shows while it is written', async ($, on) => {
  const chunks = [{ kind: 'thinking', index: 0, text: 'hm' }, { kind: 'text', index: 1, text: 'Hallo **We' }, { kind: 'text', index: 1, text: 'lt**' }, { kind: 'stop', stopReason: 'end_turn', usage: null }] as const
  const result = { turnId: 't', index: 0, answer: 'Hallo **Welt**', toolUses: [], stopReason: 'end_turn' as const, usage: null }
  on('turn.step', async function* () { for (const c of chunks) yield c; return result })
  const seen: unknown[] = [], stream = $.turn.step({ turnId: 't', index: 0, model: 'm', messageCount: 1 })
  let live = ''
  for await (const c of stream) {
    seen.push(c)
    if (c.kind === 'text' && live === '') {
      const ui = await $.ui.mount({ plugin: 'shellaris', surface: 'terminal', component: 'Spinner', requestId: 's', props: { word: 'x', message: null, suffix: '…', mode: 'responding' }, viewport: { columns: 60, rows: 30, isFullscreen: true } } as never)
      live = (await ui.find({ type: 'Text', text: /Hallo/ }))?.text ?? ''
      await ui.unmount()
    }
  }
  expect(seen).toEqual([...chunks])
  expect(live).toContain('Hallo')
})

test('what a command printed stands on a card, coloured output stays as it is', async ($, on) => {
  on('ui.render', ($, e) => $.ui.resolve(e).Text({ children: 'eigen' }))
  const card = async (text: string) => {
    const ui = await $.ui.mount({ plugin: 'shellaris', surface: 'terminal', component: 'CommandOutput', requestId: 'c', props: { command: 'effort', args: '', text, isErrored: false }, viewport: { columns: 60, rows: 30, isFullscreen: true } } as never)
    // The command itself always stands above, as the person's bubble.
    const found = await Promise.all([/\/effort/, /^Erledigt$/, /eigen/].map(async text => (await ui.find({ type: 'Text', text })) !== undefined))
    await ui.unmount()
    return found
  }
  expect([await card('Erledigt'), await card('\x1b[31mrot')]).toEqual([[true, true, false], [true, false, true]])
})

test('no raw mark shows at any moment while a reply is written', () => {
  const reply = 'Ich **sehe** nach.\n\n## Was fehlt\n\n1. Mit `bcrypt` verschlüsseln\n\n| Datei | Zeilen |\n| --- | ---: |\n| `auth.ts` | 84 |\n\n### Der Schritt\n\n```ts\nconst a = 1\n```\n\n- **Sicher**: nur [auth.ts](src/auth.ts)\n\n> [!TIP]\n> Mit `npm test`.\n\n---\n\nFertig ~~alt~~ und *neu* und 2 * 3.'
  const raw: string[] = []
  for (let i = 1; i <= reply.length; i++) for (const b of blocks(mend(reply.slice(0, i)))) {
    const texts = b.kind === 'table' ? b.rows.flat() : 'text' in b ? [b.text] : []
    const seen = texts.flatMap(t => inline(t).map(s => s.text)).join('')
    if (/\||\[!|\]\(|\*\*|```|~~|\*n|#+\s*$/.test(seen)) raw.push(`${JSON.stringify(reply.slice(Math.max(0, i - 20), i))} shows ${JSON.stringify(seen.slice(-30))}`)
  }
  expect(raw).toEqual([])
})

test('what a reply says stays as it was written', () => {
  const said = (line: string) => inline(line).map(x => x.text).join('')
  const lines: [string, string][] = [
    ['C:\\Users\\me\\.claude\\settings.json', 'C:\\Users\\me\\.claude\\settings.json'], ['\\\\server\\share\\_neu_', '\\\\server\\share\\_neu_'],
    ['\\*args, \\*\\*kwargs', '*args, **kwargs'], ['x ** 2 + y ** 2', 'x ** 2 + y ** 2'], ['Datei __init__.py', 'Datei __init__.py'], ['__fett__ und ~~weg~~', 'fett und weg'],
    ['[Foo](https://de.wikipedia.org/wiki/Foo_(Bar)) gut', 'Foo gut'],
  ]
  expect(lines.map(([l]) => said(l))).toEqual(lines.map(([, want]) => want))
  expect(blocks('## Einführung in C#')).toEqual([{ kind: 'head', level: 2, text: 'Einführung in C#' }])
  expect(blocks('> [!INFO]\n> Etwas')).toEqual([{ kind: 'quote', type: '', text: '[!INFO]\nEtwas' }])
})

test('code inside a list stays whole, and so does what comes after it', () => {
  const deep = '- Punkt\n  - Unterpunkt:\n    ```python\n    def f():\n        return 1\n    ```\n- Ende'
  expect(blocks(deep)).toEqual([{ kind: 'text', text: deep }])
  expect(blocks('- ```bash\n  npm i\n  ```\n- Zweiter\n\nUnd **danach**.').map(b => b.kind)).toEqual(['text'])
  const [todo] = blocks('- [ ] Führe aus:\n  ```bash\n  npm i\n  ```')
  expect(todo).toEqual({ kind: 'todo', items: [{ isDone: false, text: 'Führe aus:', depth: 0 }] })
})

test('signs are as wide as the terminal draws them', () => {
  expect(['⚠️', '✅', '1️⃣', '🆕', 'ä', '日本', '❤️', '🎙', '🎤', '🇩🇪', '⭐', '✓'].map(cells)).toEqual([2, 2, 2, 2, 1, 4, 2, 1, 2, 2, 2, 1])
})

test('a program that ends its lines with carriage returns is heard', () => {
  expect(printed('eins\r\r\nzwei\r\r\n')).toBe('eins\nzwei')
  expect(printed('Laden 100 %\r')).toBe('Laden 100 %')
  expect(printed('10 %\r20 %\r100 %\nfertig')).toBe('100 %\nfertig')
})

test('a typed command takes as many rows as Claude Code gives it', () => {
  // Seen in the real thing: columns, rows, text.
  const seen: [number, number, string][] = [
    [120, 2, "/ponytail:ponytail-help kurz und  zwei Blanks wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  wort  "],
    [120, 2, "/ponytail:ponytail-help ääääääääääääääääääääääääääääääääääääääää öööööööööööööööööööööööööööööööööööööööö Umlaute 日本語 gemischt über über über über über über über über über über über über "],
    [100, 3, "/ponytail:ponytail-help xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx yyyyyyyy danach geht es weiter xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx Ende"],
    [100, 3, "/ponytail:ponytail-help xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx yyyyyyy danach geht es weiter xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx Ende"],
    [100, 3, "/ponytail:ponytail-help xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx yyyyyyyyy danach geht es weiter xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx Ende"],
    [100, 5, "/ponytail:ponytail-help bleibt nichts der Terminalfenster ab Rand dass dass ich Terminalfenster Donaudampfschifffahrtsgesellschaft nichts will bleibt zu Donaudampfschifffahrtsgesellschaft sitzt und immer der und gleich ich und und gleich immer nichts nichts sitzt dass daneben Terminalfenster zu bleibt immer bleibt ab und dass Donaudampfschifffahrtsgesellschaft nichts ich nichts nichts zu gleich Hintergrundbild Hintergrundbild nich"],
    [137, 3, "/ponytail:ponytail-help xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx yyyyyyyyyyyy danach geht es weiter xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx xxxxxxxxxx Ende"],
    [137, 4, "/ponytail:ponytail-help Hintergrundbild an immer bleibt nichts und will dass will an und zu Donaudampfschifffahrtsgesellschaft ab daneben Rand gleich dass Hintergrundbild gleich an und immer sitzt Hintergrundbild daneben Donaudampfschifffahrtsgesellschaft gleich daneben der will bleibt und bleibt der daneben immer nichts an ich will sitzt dass nichts daneben ich daneben nichts daneben Rand Hintergrundbild dass nichts gleich an nichts Rand und Termina"],
    [137, 4, "/ponytail:ponytail-help erste Zeile\nzweite Zeile ist etwas länger als die erste\n\nund noch eine"],
  ]
  expect(seen.map(([columns, , text]) => rowsIn(`❯ ${text}`, columns - 1))).toEqual(seen.map(([, rows]) => rows))
  expect([rowsIn('/voice', 80), rowsIn(`/a ${'z'.repeat(90)}`, 80), rowsIn('/a\tb', 80)]).toEqual([1, undefined, undefined])
})

test('what was typed and what came of it are read from the rows Claude Code keeps', () => {
  expect(typedIn('<command-name>/effort</command-name>\n  <command-message>effort</command-message>\n  <command-args>high</command-args>')).toBe('/effort high')
  expect(typedIn('<command-message>a:b</command-message>\n<command-name>a:b</command-name>\n<command-args></command-args>')).toBe('/a:b')
  expect([typedIn('<bash-input>echo hallo</bash-input>'), typedIn('Hallo')]).toEqual(['! echo hallo', undefined])
  expect(outputIn('<local-command-stdout>Set model to `Haiku 5.5`</local-command-stdout>')).toBe('Set model to Haiku 5.5')
  expect(outputIn('<local-command-stdout>\x1b[2mCompacted\x1b[22m</local-command-stdout>')).toBe('Compacted')
  expect(outputIn('<bash-stdout>eins\n\ndrei\n</bash-stdout><bash-stderr></bash-stderr>')).toBe('eins\n\ndrei')
  // Not certain how it shows, so the bar stays.
  expect(['<bash-stdout></bash-stdout><bash-stderr>fehlt</bash-stderr>', '<local-command-stdout>a\nb</local-command-stdout>', '<bash-stdout>\n a</bash-stdout><bash-stderr></bash-stderr>', '<bash-stdout>ok\n{"a":1}</bash-stdout><bash-stderr></bash-stderr>', 'Hallo'].map(outputIn)).toEqual([undefined, undefined, undefined, undefined, undefined])
})

test('a row goes below a command only where nothing but its own output stands between', () => {
  const row = (text: string, door = 'command', more: Partial<Added> = {}): Added => ({ door, type: 'user', text: () => text, ...more }), line = (name: string) => row('', 'attachment', { type: 'attachment', name })
  const typed = (name: string) => row(`<command-name>${name}</command-name><command-args></command-args>`), out = (text: string, door?: string) => row(`<local-command-stdout>${text}</local-command-stdout>`, door)
  const run = (...rows: Added[]) => { const f = follower(), got = rows.map(r => f.add(r)); return { below: got.at(-1), last: f.last(), now: f.now() } }
  expect(run(typed('/effort'), out('Cancelled')).below).toEqual({ text: '/effort', under: 'Cancelled', extra: 0, isCard: true })
  expect(run(row('<bash-input>ls</bash-input>'), row('<bash-stdout>a\nb</bash-stdout><bash-stderr></bash-stderr>')).below).toEqual({ text: '! ls', under: 'a\nb', extra: 0, isCard: false })
  // Someone else's words, a reply or a line of unknown kind in between, or output Claude Code asks the mod to draw.
  expect([run(typed('/a'), row('Hallo', 'prompt'), out('x')).below, run(typed('/a'), row('ok', 'response', { type: 'assistant' }), out('x')).below, run(typed('/a'), line('news'), out('x')).below, run(typed('/a'), row('<local-command-stdout>x</local-command-stdout>', 'command', { type: 'system' })).below]).toEqual([undefined, undefined, undefined, undefined])
  // A skill's bar is the last row, with a line for each file it was given; what only Claude reads does not count.
  expect(run(typed('/skill'), row('Base directory', 'note', { isMeta: true }), line('skill_listing'), line('file'), line('file')).last).toEqual({ text: '/skill', extra: 2 })
  expect([run(typed('/skill'), line('news')).last, run(typed('/skill'), row('ok', 'response', { type: 'assistant' })).last]).toEqual([undefined, undefined])
  // After a compaction come lines for what it kept.
  expect(run(typed('/compact'), out('Compacted', 'compaction'), line('compact_file_reference'), line('invoked_skills')).now).toEqual({ rows: 2, extra: 2 })
})

test('signs that belong together are counted once', () => {
  expect(['👍🏽', '👨‍👩‍👧', '👍🏽 👍🏽', '🇩🇪'].map(cells)).toEqual([2, 2, 5, 2])
})

