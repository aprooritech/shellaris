// The look of the Windows Terminal window itself: its own settings file, which it reads again as soon as it changes.
import type { EngineInterface } from 'claude-code'

export type Fenster = { opacity?: number; useAcrylic?: boolean; backgroundImage?: string; backgroundImageOpacity?: number; backgroundImageStretchMode?: string }

/** Where the object that follows `key` starts and ends, texts and comments skipped; undefined when there is none. */
export function objectAfter(raw: string, key: string, from = 0, to = raw.length): [number, number] | undefined {
  let depth = 0, start = -1, isNamed = false
  for (let i = from; i < to; i++) {
    const two = raw.slice(i, i + 2)
    if (two === '//') { i = (raw.indexOf('\n', i) + 1 || to) - 1; continue }
    if (two === '/*') { const end = raw.indexOf('*/', i + 2); if (end < 0) return undefined; i = end + 1; continue }
    const c = raw[i]!
    if (c === '"') {
      let j = i + 1
      while (j < to && raw[j] !== '"') j += raw[j] === '\\' ? 2 : 1
      if (depth === 1 && start < 0) isNamed = raw.slice(i + 1, j) === key && /^\s*:/.test(raw.slice(j + 1))
      i = j
    } else if (c === '{' || c === '[') {
      if (depth === 1 && isNamed && start < 0) { if (c === '[') return undefined; start = i }
      depth++
    } else if (c === '}' || c === ']') {
      depth--
      if (depth === 1 && start >= 0) return [start, i + 1]
    } else if (c === ',' && depth === 1) isNamed = false
  }
  return undefined
}

const plain = (text: string) => JSON.parse(text.replace(/^\uFEFF/, '').replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '$1').replace(/("(?:[^"\\]|\\.)*")|,(?=\s*[}\]])/g, '$1')) as Record<string, unknown>

/** What holds for all profiles now. */
export function fensterOf(raw: string): Fenster {
  const all = objectAfter(raw, 'profiles'), own = all && objectAfter(raw, 'defaults', ...all)
  try { return own ? (plain(raw.slice(...own)) as Fenster) : {} } catch { return {} }
}

/**
 * The file with some of that changed (undefined takes a setting out); undefined when it is not understood. Outside `defaults`
 * every character stays; inside it the values stay, but comments are lost (the copy beside the file still has them).
 */
export function withFenster(raw: string, patch: Fenster): string | undefined {
  const all = objectAfter(raw, 'profiles'), own = all && objectAfter(raw, 'defaults', ...all)
  if (!all) return undefined
  try {
    // A "defaults" that is null or oddly written: a second one beside it would not count.
    if (!own && 'defaults' in plain(raw.slice(...all))) return undefined
    const next = { ...(own ? plain(raw.slice(...own)) : {}), ...patch }, line = raw.slice(raw.lastIndexOf('\n', own ? own[0] : all[0]) + 1), indent = /^[ \t]*/.exec(line)![0]
    const text = JSON.stringify(next, null, 4).replace(/\n/g, `\n${indent}`)
    const out = own ? raw.slice(0, own[0]) + text + raw.slice(own[1]) : `${raw.slice(0, all[0] + 1)}\n${indent}    "defaults": ${text},${raw.slice(all[0] + 1)}`
    plain(out)
    return out
  } catch {
    return undefined
  }
}

async function file($: EngineInterface): Promise<string | undefined> {
  const local = await $.env.get('LOCALAPPDATA')
  if (local === undefined) return undefined
  for (const path of [`${local}\\Packages\\Microsoft.WindowsTerminal_8wekyb3d8bbwe\\LocalState\\settings.json`, `${local}\\Microsoft\\Windows Terminal\\settings.json`]) if (await $.fs.exists(path).catch(() => false)) return path
  return undefined
}

export async function readFenster($: EngineInterface): Promise<Fenster | undefined> {
  const path = await file($)
  return path === undefined ? undefined : $.fs.read(path).then(fensterOf, () => undefined)
}

/** Changes the window for all profiles; the file as it was before the first change stays beside it. */
export async function changeFenster($: EngineInterface, patch: Fenster): Promise<boolean> {
  const path = await file($)
  if (path === undefined) return false
  const version = (await $.fs.stat(path)).version ?? 0, raw = await $.fs.read(path), next = withFenster(raw, patch)
  if (next === undefined) return false
  const old = `${path}.before-shellaris`
  if (!(await $.fs.exists(old).catch(() => true))) await $.fs.write(old, raw)
  // Only over the file just read; a write that broke off may have left half of it, so what stood there goes back.
  const done = await $.fs.write(path, next, { ifVersion: version }).catch(() => undefined)
  if (done === undefined) await $.fs.write(path, raw)
  return done?.isSet === true
}
