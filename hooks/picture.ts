// Pictures for a terminal that shows only letters: each cell is a half block, its two halves two pixels.
import type { EngineInterface } from 'claude-code'

// Windows decodes the file; the path and the size arrive as variables, never as part of the script.
// shortcut: Windows only, add another decoder when someone needs pictures on a Mac or Linux.
const SCRIPT = `
Add-Type -AssemblyName System.Drawing
$from = [System.Drawing.Image]::FromFile($env:SHELLARIS_BILD)
$w = [int]$env:SHELLARIS_BREIT; $h = [int]$env:SHELLARIS_HOCH
$f = [Math]::Min([double]1, [Math]::Min([double]$w / $from.Width, [double]$h / $from.Height))
$w = [Math]::Max(1, [int]($from.Width * $f)); $h = [Math]::Max(1, [int]($from.Height * $f))
$to = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($to)
$g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
$g.DrawImage($from, (New-Object System.Drawing.Rectangle 0, 0, $w, $h))
$d = $to.LockBits((New-Object System.Drawing.Rectangle 0, 0, $w, $h), 'ReadOnly', $to.PixelFormat)
$b = New-Object byte[] ($w * $h * 4)
[System.Runtime.InteropServices.Marshal]::Copy($d.Scan0, $b, 0, $b.Length)
[Console]::Out.Write("$w $h " + [Convert]::ToBase64String($b))
`
// The engine has both; TypeScript's es2023 library does not know them yet.
type Base64 = { toBase64(): string; fromBase64(text: string): Uint8Array }
export type Cells = { cells: string; columns: number; rows: number }

/** BGRA pixels as a Raster's cells; see-through pixels stay the terminal's own ground, colours are rounded so few pairs are needed. */
export function halfBlocks(pixels: Uint8Array, width: number, height: number): Cells {
  const rows = Math.ceil(height / 2), out = new Uint32Array(width * rows * 3), CLEAR = 0x01000000
  const at = (x: number, y: number) => {
    const i = (y * width + x) * 4
    if (y >= height || pixels[i + 3]! < 128) return CLEAR
    const round = (v: number) => Math.min(255, Math.round(v / 8) * 8)
    return (round(pixels[i + 2]!) << 16) | (round(pixels[i + 1]!) << 8) | round(pixels[i]!)
  }
  for (let y = 0; y < rows; y++) for (let x = 0; x < width; x++) {
    const up = at(x, y * 2), low = at(x, y * 2 + 1), i = (y * width + x) * 3
    // With only the lower half to paint the block stands on its foot, for the ground cannot be a letter's colour.
    const [sign, ink, back] = up === CLEAR && low === CLEAR ? [0x20, CLEAR, CLEAR] : up === CLEAR ? [0x2584, low, CLEAR] : [0x2580, up, low]
    out[i] = sign!; out[i + 1] = ink!; out[i + 2] = back!
  }
  return { cells: (new Uint8Array(out.buffer) as unknown as Base64).toBase64(), columns: width, rows }
}

const known = new Map<string, Cells>()

/** A picture as half blocks for a `Raster`, fitted into the box; undefined when it cannot be read. */
export async function loadPicture($: EngineInterface, path: string, columns: number, rows: number): Promise<Cells | undefined> {
  const stat = await $.fs.stat(path).catch(() => undefined)
  if (stat === undefined || stat.kind !== 'file' || stat.size > 20_000_000 || (await $.session.info()).platform !== 'windows') return undefined
  const key = `${path}|${stat.mtimeMs}|${stat.size}|${columns}x${rows}`, old = known.get(key)
  if (old) return old
  const env = { SHELLARIS_BILD: path.replace(/\//g, '\\'), SHELLARIS_BREIT: String(Math.min(columns, 200)), SHELLARIS_HOCH: String(Math.min(rows, 100) * 2) }
  const ran = await $.process.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', SCRIPT], { env, timeoutMs: 15_000 }).catch(() => undefined)
  const [w, h, data] = ran?.exitCode === 0 ? ran.stdout.trim().split(' ') : []
  if (!data) return undefined
  const picture = halfBlocks((Uint8Array as unknown as Base64).fromBase64(data), Number(w), Number(h))
  known.set(key, picture)
  if (known.size > 40) known.delete(known.keys().next().value!)
  return picture
}
