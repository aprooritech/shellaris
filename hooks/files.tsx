// The "Dateien" tab: where one is, what is being written this moment, what this chat made, and the project's folders.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, On, RenderElement, RenderInput } from 'claude-code'

import type { FilesState, Touched } from '../types'
import { loadPicture } from './picture'
import { button, focused, setFocus } from './pill'
import { P, S } from './settings'
import { readAgents, readLive, readRev, readTab, readTouched } from './state'
import { many, t } from './i18n'
import { base, cells, cut, ICON, middle, rel, slash } from './ui'

const files = atom({ plugin: 'shellaris', key: 'files' } as const, { open: [], shut: [], file: null, isDiff: true, isAll: false }, { shape: 'files-1' })
function change($: EngineInterface, fn: (f: FilesState) => Partial<FilesState>) { return update($, files, f => ({ ...f, ...fn(f) })) }

// What each file's edits looked like, for the "Änderungen" view.
// shortcut: kept in memory only, a reload of the mod leaves the plain file view; read it back from the transcript if that matters.
const patches = new Map<string, string>()

/** The hunks of a tool's patch as a unified diff. */
export function diffOf(patch: { oldStart: number; oldLines: number; newStart: number; newLines: number; lines: string[] }[]): string {
  return patch.map(h => `@@ -${h.oldStart},${h.oldLines} +${h.newStart},${h.newLines} @@\n${h.lines.filter(l => !l.startsWith('\\')).join('\n')}`).join('\n')
}

/** Every folder above a path, so the tree can open the way to a changed file. */
export function above(path: string): string[] {
  const parts = path.split('/').slice(0, -1)
  return parts.map((_, i) => parts.slice(0, i + 1).join('/'))
}

const QUIET = /^(node_modules|\.git|dist|build|out|\.next|\.venv|venv|__pycache__|\.cache|target|vendor|coverage)$/
const PICTURE = /\.(png|jpe?g|gif|bmp)$/i
type Kind = { icon: string; color: string }
/** A quiet sign for what a file is. */
export function kindOf(name: string): Kind {
  const end = name.toLowerCase().split('.').pop() ?? ''
  if (/^(tsx?|jsx?|mjs|cjs|py|java|kt|cs|cpp|c|h|hpp|go|rs|rb|php|swift|lua|luau|sh|ps1|bat|cmd|sql|vue|svelte)$/.test(end)) return { icon: '◇', color: P.link }
  if (/^(html?|css|scss|sass|less)$/.test(end)) return { icon: '#', color: 'warning' }
  if (/^(png|jpe?g|gif|bmp|webp|svg|ico|mp4|mp3|wav)$/.test(end)) return { icon: '▧', color: 'permission' }
  if (/^(json|ya?ml|toml|xml|csv|ini|env|lock|config|conf)$/.test(end)) return { icon: '≡', color: 'success' }
  return { icon: '▪', color: P.dim }
}

const sum = (t: Touched) => ({ plus: t.plus > 0 ? `+${t.plus}` : '', minus: t.minus > 0 ? `−${t.minus}` : '' })

export async function drawFiles($: EngineInterface, e: RenderInput<'Pane'>): Promise<RenderElement> {
  const { Box, Button, Text } = $.ui.resolve(e)
  const f = await read($, files)
  await readRev($)
  const [touched, live, agents, root, cwd] = await Promise.all([readTouched($), readLive($), readAgents($), $.session.root(), $.session.cwd()])
  if (f.file !== null) return drawPreview($, e, f, root, touched)

  const width = e.props.bodyColumns - 3, mine = new Map(touched.map(t => [rel(root, t.path), t]))
  const writing = new Map(live.map(l => [rel(root, l.path), agents.find(a => a.id === l.agent && a.id !== 'main')?.label ?? '']))
  const here = rel(root, cwd)
  const where = [base(root), ...(here === slash(cwd) ? [] : here.split('/'))].join(' › ')
  // A file being written: animated where the surface can, plain words elsewhere.
  const glow = (key: string, text: string, note: string, before = '') => {
    if (e.surface !== 'terminal') return <Text color={P.accent}>{before}{ICON.stift} {text} {note}</Text>
    const { Client } = $.ui.resolve(e)
    return <Client key={key} module="./shimmer.tsx" props={{ text, note, before, accent: P.accent, light: P.accent2, glow: P.glow, line: P.line, isStill: !S.bewegung }} width={width} height={1} />
  }

  const recent = [...touched].reverse().filter(t => !writing.has(rel(root, t.path))), shown = f.isAll ? recent : recent.slice(0, 8)
  // The focus keeps its place in the row of buttons, where the preview has one that starts a program.
  const show = async (path: string) => {
    await change($, () => ({ file: path, isDiff: true }))
    // Nobody is told of a move of our own.
    await $.ui.focus({ requestId: 'shellaris', key: 'zurueck' }).then(() => setFocus($, 'Pane', 'zurueck')).catch(() => {})
  }
  const row = (t: Touched) => {
    const path = rel(root, t.path), { plus, minus } = sum(t), right = [plus, minus].filter(Boolean).join(' ')
    const room = width - cells(right) - 3, name = base(path), folder = path.slice(0, path.length - name.length)
    const short = cells(path) <= room ? folder : `${middle(folder.slice(0, -1), Math.max(0, room - cells(name) - 1))}/`
    const label = cut(name, room), dir = cells(short) + cells(label) <= room ? short : ''
    return (
      <Button key={`neu:${path}`} plain onPress={() => show(path)}>
        <Text color={P.accent}>{t.kind === 'new' ? ICON.neu : ICON.stift}</Text> <Text dimColor>{dir}</Text>{label}{' '.repeat(Math.max(1, width - 2 - cells(dir) - cells(label) - cells(right)))}<Text color="success">{plus}</Text>{plus && minus ? ' ' : ''}<Text color="error">{minus}</Text>
      </Button>
    )
  }

  const startedAt = (await $.session.usage()).startedAt
  const auto = new Set([...mine.keys(), ...writing.keys()].filter(p => !p.includes(':')).flatMap(above))
  const isOpen = (dir: string) => f.open.includes(dir) || (auto.has(dir) && !f.shut.includes(dir))
  const tree: RenderElement[] = []
  const walk = async (dir: string, depth: number): Promise<void> => {
    const found = await $.fs.list(dir === '' ? root : `${slash(root)}/${dir}`).catch(() => [])
    // A file not on disk yet, but already being written, stands in its folder too.
    const coming = [...writing.keys()].filter(p => !p.includes(':') && p.slice(0, Math.max(0, p.lastIndexOf('/'))) === dir && !found.some(x => x.name === base(p)))
    const all = [...found, ...coming.map(p => ({ name: base(p), kind: 'file' as const, mtimeMs: 0 }))].sort((a, b) => Number(b.kind === 'dir') - Number(a.kind === 'dir') || a.name.localeCompare(b.name, 'de', { numeric: true }))
    const guide = '│ '.repeat(depth)
    for (const x of all.slice(0, 200)) {
      const path = dir === '' ? x.name : `${dir}/${x.name}`, room = width - depth * 2 - 2
      if (x.kind === 'dir') {
        const isQuiet = QUIET.test(x.name), is = !isQuiet && isOpen(path), isHere = path === here
        tree.push(
          <Button key={`ordner:${path}`} plain onPress={() => change($, s => (is ? { open: s.open.filter(o => o !== path), shut: [...s.shut, path] } : { open: [...s.open, path], shut: s.shut.filter(o => o !== path) }))}>
            <Text color={P.line}>{guide}</Text><Text color={isQuiet ? P.line : P.accent}>{is ? ICON.auf : ICON.zu}</Text> <Text bold={!isQuiet} dimColor={isQuiet}>{cut(x.name, room - 10)}</Text>{isHere ? <Text dimColor>  {t('you are here')}</Text> : ''}
          </Button>,
        )
        if (is) await walk(path, depth + 1)
        continue
      }
      const note = writing.get(path)
      if (note !== undefined) { tree.push(glow(`baum:${path}`, cut(x.name, room), '', guide)); continue }
      const own = mine.get(path), isByCommand = own === undefined && x.mtimeMs > startedAt, { icon, color } = kindOf(x.name), name = cut(x.name, room - 3)
      const mark = own ? (own.kind === 'new' ? ICON.neu : ICON.stift) : isByCommand ? '•' : ''
      tree.push(
        <Button key={`datei:${path}`} plain onPress={() => show(path)}>
          <Text color={P.line}>{guide}</Text><Text color={color}>{icon}</Text> {mark === '' ? name : <Text color={P.accent}>{name}{' '.repeat(Math.max(1, room - cells(name) - 1))}{mark}</Text>}
        </Button>,
      )
    }
    if (all.length > 200) tree.push(<Text dimColor>{guide}… {t('{0} more', all.length - 200)}</Text>)
  }
  await walk('', 0)

  return (
    <Box flexDirection="column">
      <Text bold wrap="truncate-start">{ICON.ordner} {where}</Text>
      {writing.size > 0 && (
        <Box flexDirection="column" marginTop={1}>
          <Text bold color={P.accent}>{t('Being written now')}</Text>
          {[...writing].slice(0, 6).map(([path, who]) => glow(`jetzt:${path}`, middle(path, width - 4 - (who ? Math.min(20, cells(who) + 1) : 0)), who && cut(who, 18)))}
        </Box>
      )}
      <Text> </Text>
      <Box flexDirection="column" overflowY="scroll" paddingRight={3}>
        <Text bold>{t('In this chat')} <Text dimColor>{touched.length || ''}</Text></Text>
        {touched.length === 0 && writing.size === 0 && <Text dimColor>{t('No file changed yet.')}</Text>}
        {shown.map(row)}
        {recent.length > 8 && <Button key="alle" plain dimColor onPress={() => change($, s => ({ isAll: !s.isAll }))}>{f.isAll ? `  ${t('show fewer')}` : `  … ${t('{0} more', recent.length - 8)}`}</Button>}
        <Text> </Text>
        <Text bold>{t('Project')}</Text>
        {tree.length === 0 ? <Text dimColor>{t('This folder is empty.')}</Text> : tree}
      </Box>
    </Box>
  )
}

const MAX = 1_000_000
/** What its own program only shows. Anything else goes to an editor: Windows would run a .js, .bat or .ps1 it is asked to open. */
const SHOWN = /\.(png|jpe?g|gif|bmp|webp|svg|pdf|html?|mp4|mp3|wav|csv|docx|xlsx|pptx)$/i

async function openFile($: EngineInterface, path: string) {
  const { platform } = await $.session.info()
  if (platform !== 'windows') {
    const ran = await $.process.run([platform === 'macos' ? 'open' : 'xdg-open', path], { timeoutMs: 15_000 }).catch(() => undefined)
    if (ran?.exitCode !== 0) $.ui.toast(t('The file could not be opened'))
    return
  }
  // explorer.exe answers 1 even when it opened the file.
  if (SHOWN.test(path)) return void $.process.run(['explorer.exe', path]).catch(() => $.ui.toast(t('The file could not be opened')))
  const code = `${await $.env.get('LOCALAPPDATA')}\\Programs\\Microsoft VS Code\\Code.exe`, app = (await $.fs.exists(code).catch(() => false)) ? code : 'notepad.exe'
  // Start-Process lets go of the editor; one we ran ourselves would be closed again after 30 seconds. The names travel as variables.
  const ran = await $.process.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', "Start-Process -FilePath $env:SHELLARIS_APP -ArgumentList ('\"{0}\"' -f $env:SHELLARIS_DATEI)"], { env: { SHELLARIS_APP: app, SHELLARIS_DATEI: path } }).catch(() => undefined)
  if (ran?.exitCode !== 0) $.ui.toast(t('The editor could not be opened'))
}

async function drawPreview($: EngineInterface, e: RenderInput<'Pane'>, f: FilesState, root: string, touched: Touched[]): Promise<RenderElement> {
  const { Box, Button, Code, Text } = $.ui.resolve(e)
  const path = f.file!, full = path.includes(':') || path.startsWith('/') ? path : `${slash(root)}/${path}`, width = e.props.bodyColumns - 3
  const own = touched.find(x => rel(root, x.path) === path), diff = patches.get(slash(full).toLowerCase()), isDiff = f.isDiff && diff !== undefined
  const windows = full.replace(/\//g, '\\')
  const pill = (key: string, label: string, onPress: () => unknown, isOn = false) => button({ Box, Button, Text }, key, label, onPress, isOn ? { ground: P.accent, ink: P.on, isBold: true } : { ground: P.raised, ink: P.text })
  let body: RenderElement
  const stat = await $.fs.stat(full).catch(() => undefined)
  if (isDiff) body = <Code source={diff} path={path} format="diff" />
  else if (stat === undefined) body = <Text dimColor>{t('This file no longer exists.')}</Text>
  else if (PICTURE.test(path)) {
    const picture = e.surface === 'terminal' ? await loadPicture($, full, width, Math.max(6, e.props.scroll.bodyRows - 10)) : undefined
    if (picture === undefined || e.surface !== 'terminal') body = <Text dimColor>{t('The picture cannot be shown here. “Open” shows it in the picture viewer.')}</Text>
    else {
      const { Raster } = $.ui.resolve(e)
      body = <Raster key="bild" {...picture} />
    }
  } else if (stat.size > MAX) body = <Text dimColor>{t('The file is too big for the preview ({0} MB).', Math.round(stat.size / MAX))}</Text>
  else {
    const text = await $.fs.read(full).catch(() => undefined)
    if (text === undefined) body = <Text dimColor>{t('The file cannot be read.')}</Text>
    else if (text.includes('\0')) body = <Text dimColor>{t('This is not a text file.')}</Text>
    else if (text === '') body = <Text dimColor>{t('The file is empty.')}</Text>
    else {
      const lines = text.replace(/\r/g, '').split('\n'), rest = lines.length - 500
      body = <Box flexDirection="column"><Code source={lines.slice(0, 500).join('\n')} path={path} startLine={1} />{rest > 0 && <Text dimColor>… {many(rest, '{0} more line', '{0} more lines')}</Text>}</Box>
    }
  }
  const { plus, minus } = own ? sum(own) : { plus: '', minus: '' }
  return (
    <Box flexDirection="column">
      <Box gap={1}>{pill('zurueck', `‹ ${t('Back')}`, () => change($, () => ({ file: null })))}{diff !== undefined && pill('sicht:diff', t('Changes'), () => change($, () => ({ isDiff: true })), isDiff)}{diff !== undefined && pill('sicht:datei', t('File'), () => change($, () => ({ isDiff: false })), !isDiff)}</Box>
      <Text> </Text>
      <Text bold wrap="truncate-start">{path}</Text>
      {own && <Text dimColor>{own.kind === 'new' ? t('created in this chat') : t('changed in this chat')}  <Text color="success">{plus}</Text> <Text color="error">{minus}</Text></Text>}
      <Box gap={1} flexWrap="wrap">
        {pill('erwaehnen', `@ ${t('Mention')}`, () => $.prompt.fill({ text: `@${path} `, mode: 'insert' }))}
        {pill('oeffnen', SHOWN.test(path) ? `${ICON.web} ${t('Open')}` : `${ICON.web} ${t('Editor')}`, () => openFile($, windows))}
        {pill('kopieren', `⧉ ${t('Path')}`, async () => { const r = await $.ui.copy({ text: windows, surface: e.surface }); $.ui.toast(r.isCopied ? t('Path copied') : t('Copying did not work')) })}
      </Box>
      <Text> </Text>
      <Box flexDirection="column" overflowY="scroll" paddingRight={3}>{body}</Box>
    </Box>
  )
}

export function registerFiles(on: On) {
  on('tool.call', { tool: ['Edit', 'Write'] }, async ($, e, next) => {
    const ran = await next(e)
    const patch = ran.deny === undefined && ran.isError !== true ? (ran.result as { structuredPatch?: Parameters<typeof diffOf>[0] } | undefined)?.structuredPatch : undefined
    if (patch?.length) {
      const key = slash(e.file_path).toLowerCase(), all = [patches.get(key), diffOf(patch)].filter(Boolean).join('\n')
      patches.delete(key)
      patches.set(key, all.length > 20_000 ? diffOf(patch).slice(0, 20_000) : all)
      if (patches.size > 30) patches.delete(patches.keys().next().value!)
    }
    return ran
  })

  // Right opens the folder in focus and left closes it, as in any file tree; left also leaves the preview.
  on('ui.key', { component: 'Pane', key: ['left', 'right', 'backspace'] }, async ($, e, next) => {
    if (e.requestId !== 'shellaris' || (await readTab($)) !== 'dateien') return next(e)
    if ((await read($, files)).file !== null) {
      if (e.key !== 'right') { await change($, () => ({ file: null })); return {} }
      return next(e)
    }
    const dir = /^ordner:(.*)$/.exec(focused)?.[1]
    if (dir === undefined || e.key === 'backspace') return next(e)
    await change($, s => (e.key === 'right' ? { open: [...s.open.filter(o => o !== dir), dir], shut: s.shut.filter(o => o !== dir) } : { open: s.open.filter(o => o !== dir), shut: [...s.shut.filter(o => o !== dir), dir] }))
    return {}
  })
}
