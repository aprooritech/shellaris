// What Claude is writing right now. Claude Code on Windows shows a reply only once a block of it is whole, so the text is copied
// as it streams and drawn where the spinner stands. The stream itself is passed on untouched.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, TurnStepChunk } from 'claude-code'

const writing = atom({ plugin: 'shellaris', key: 'writing' } as const, { text: '', isFirst: true, row: '' }, { shape: 'writing-2' })
export function readWriting($: EngineInterface) { return read($, writing) }
function show($: EngineInterface, text: string, isFirst: boolean) { return update($, writing, v => (v.text === text && v.isFirst === isFirst && v.row === row ? v : { text, isFirst, row })) }

/** How often the text on screen follows the stream. */
const EVERY = 120
/**
 * In a chat shorter than the window the spinner stands at its foot, far below the last message, and what is written there
 * would jump up once it is whole. So the first blocks of a chat get a row of their own at the end of the conversation.
 */
const ROWS = 16
let row = '', rows = 0
let text = '', index = -1, shownAt = 0, hasSpoken = false
/** Whether a finished block opened its turn's answer; the engine calls every block of text the first one. */
const openers = new Map<string, boolean>()
export const opens = (block: string) => openers.get(block.trim())

/** Before the first chunk of a request of the main conversation. */
export function startWriting($: EngineInterface, step: number) {
  text = ''; index = -1
  if (step === 0) hasSpoken = false
  void show($, '', true).catch(() => {})
}

/** After a chunk went on its way. */
export function followWriting($: EngineInterface, c: TurnStepChunk) {
  if (c.kind === 'text') {
    if (c.index !== index) {
      index = c.index; text = ''; row = ''
      if (rows < ROWS) {
        const id = `schreibt-${Date.now().toString(36)}-${rows++}`, mine = index
        void $.ui.place({ id }).then(r => { if (r.isPlaced && index === mine) row = id }).catch(() => {})
      }
    }
    text += c.text
    if (Date.now() - shownAt < EVERY) return
    shownAt = Date.now()
    void show($, text, !hasSpoken).catch(() => {})
  } else if (text.trim() !== '') {
    openers.set(text.trim(), !hasSpoken)
    if (openers.size > 500) openers.delete(openers.keys().next().value!)
    hasSpoken = true; text = ''; index = -1
    void show($, '', false).catch(() => {})
  }
}
