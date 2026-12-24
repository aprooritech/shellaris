// Watches what Claude and its agents do and keeps it in $.state for the panel and the bar. It never changes a call.
import type { EngineInterface, On } from 'claude-code'

import type { AgentNode, Task } from '../types'
import { followWriting, startWriting } from './live'
import { S } from './settings'
import { bumpRev, changeAgents, changeLive, changeTasks, changeTouched, MAIN, setEffort } from './state'
import { placeSkill } from './typed'
import { describeTool, slash } from './ui'

const WRITES = new Set(['Edit', 'Write', 'NotebookEdit'])
/** Tools after which files on disk may have changed. */
const CHANGES = new Set([...WRITES, 'Bash', 'PowerShell'])

/** The file a half-streamed tool input names, once its path is whole. */
export function pathIn(json: string): string | undefined {
  const m = /"(?:file_path|notebook_path)"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(json)
  return m ? slash(JSON.parse(m[1]!) as string) : undefined
}

type Patch = { lines: string[] }[]
/** Added and removed lines of a tool's patch; a new file has no patch, so its lines count. */
export function counts(patch: Patch | undefined, content?: string): { plus: number; minus: number } {
  const lines = (patch ?? []).flatMap(h => h.lines)
  if (lines.length === 0 && content !== undefined) return { plus: content === '' ? 0 : content.replace(/\n$/, '').split('\n').length, minus: 0 }
  return { plus: lines.filter(l => l.startsWith('+')).length, minus: lines.filter(l => l.startsWith('-')).length }
}

/** Changes one agent, adding it when it is new; keeps main and the newest 60. */
export function withAgent(list: AgentNode[], id: string, change: (a: AgentNode) => AgentNode): AgentNode[] {
  const known = list.some(a => a.id === id)
  const fresh: AgentNode = { id, label: 'Agent', type: '', parent: 'main', state: 'run', start: Date.now(), tokens: 0, calls: 0 }
  const next = known ? list.map(a => (a.id === id ? change(a) : a)) : [...list, change(fresh)]
  return next.length > 61 ? [next[0]!, ...next.slice(-60)] : next
}

async function setAgent($: EngineInterface, id: string | undefined, change: (a: AgentNode) => AgentNode) {
  await changeAgents($, list => withAgent(list, id ?? 'main', change))
}

/** Claude's own task list after one of its task tools ran. */
export function withTask(list: Task[], tool: string, input: Record<string, unknown>, result: unknown): Task[] {
  const word = (s: unknown): Task['state'] => (s === 'completed' ? 'done' : s === 'in_progress' ? 'run' : 'open')
  if (tool === 'TodoWrite') return ((input.todos as { content: string; status: string }[] | undefined) ?? []).map((t, i) => ({ id: String(i + 1), title: t.content, state: word(t.status), waits: [] }))
  if (tool === 'TaskCreate') {
    const task = (result as { task?: { id: string; subject: string } } | undefined)?.task
    return task ? [...list.filter(t => t.id !== task.id), { id: task.id, title: task.subject, state: 'open', waits: [] }] : list
  }
  if (tool !== 'TaskUpdate') return list
  const id = String(input.taskId), blocks = (input.addBlocks as string[] | undefined) ?? []
  return list
    .filter(t => !(t.id === id && input.status === 'deleted'))
    .map(t => t.id === id
      ? { ...t, title: typeof input.subject === 'string' ? input.subject : t.title, state: input.status === undefined ? t.state : word(input.status), owner: typeof input.owner === 'string' ? input.owner : t.owner, waits: [...new Set([...t.waits, ...((input.addBlockedBy as string[] | undefined) ?? [])])] }
      : blocks.includes(t.id) ? { ...t, waits: [...new Set([...t.waits, id])] } : t)
}

/** Empties the board. A plugin does not hear a load it asked for itself, so our own buttons call this too. */
export async function reset($: EngineInterface) {
  await changeTouched($, () => [])
  await changeLive($, () => [])
  await changeAgents($, () => [MAIN])
  await changeTasks($, () => [])
  await bumpRev($)
}

export function registerActivity(on: On) {
  // A model writes a file's text for many seconds before the tool runs, so the live mark starts with the stream.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined && e.effort !== undefined) await setEffort($, String(e.effort))
    const isMain = e.agentId === undefined && S.antwort !== 'original'
    if (isMain) startWriting($, e.index)
    const stream = next(e)
    const calls = new Map<number, { id: string; json: string; isKnown: boolean }>()
    for await (const c of stream) {
      if (c.kind === 'tool' && WRITES.has(c.name)) calls.set(c.index, { id: c.id, json: '', isKnown: false })
      const call = c.kind === 'input' ? calls.get(c.index) : undefined
      if (c.kind === 'input' && call && !call.isKnown) {
        call.json += c.json
        const path = pathIn(call.json)
        if (path !== undefined) {
          call.isKnown = true
          void changeLive($, l => [...l.filter(x => x.id !== call.id), { id: call.id, path, agent: e.agentId }]).catch(() => {})
        }
      }
      if (c.kind === 'stop' && c.usage) {
        const u = c.usage
        void setAgent($, e.agentId, a => ({ ...a, tokens: u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens + u.output_tokens })).catch(() => {})
      }
      yield c
      if (isMain) followWriting($, c)
    }
    return await stream.result
  })

  on('agent.spawn', async ($, e, next) => {
    const r = await next(e)
    if (r.agentId !== undefined) {
      const { description, subagentType, parentAgentId, workflow } = e
      await setAgent($, r.agentId, a => ({ ...a, label: description || subagentType, type: subagentType, parent: parentAgentId ?? 'main', run: workflow?.runId }))
    }
    return r
  })

  on('turn.start', async ($, e, next) => {
    await setAgent($, e.agentId, a => ({ ...a, state: 'run', start: Date.now(), end: undefined }))
    if (e.agentId === undefined) await placeSkill($, e.text).catch(() => {})
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const isGood = e.reason === 'answer'
    await setAgent($, e.agentId, a => ({ ...a, state: isGood || a.id === 'main' ? 'done' : 'fail', end: Date.now(), tool: undefined }))
    // A call the person cut never reaches tool.call: nothing of this loop is being written any more.
    await changeLive($, l => (l.some(x => x.agent === e.agentId) ? l.filter(x => x.agent !== e.agentId) : l))
    await bumpRev($)
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    // Our own tool only waits for an answer; nobody "does" it.
    if (String(e.tool).startsWith('mcp__shellaris__')) return next(e)
    const { verb, target } = describeTool(e.tool, e)
    await setAgent($, e.agentId, a => ({ ...a, tool: e.tool, doing: target ? `${verb}: ${target}` : verb, calls: a.calls + 1 }))
    const path = e.tool === 'Edit' || e.tool === 'Write' ? slash(e.file_path) : e.tool === 'NotebookEdit' ? slash(e.notebook_path) : undefined
    if (path !== undefined) await changeLive($, l => [...l.filter(x => x.id !== e.tool_use_id), { id: e.tool_use_id, path, agent: e.agentId }])
    try {
      const ran = await next(e)
      if (ran.deny === undefined && ran.isError !== true) {
        if (path !== undefined) {
          const made = ran.result as { type?: string; structuredPatch?: Patch; content?: string } | undefined
          const n = counts(made?.structuredPatch, e.tool === 'Write' ? made?.content : undefined)
          await changeTouched($, list => {
            const old = list.find(t => t.path === path)
            const kind = old?.kind ?? (made?.type === 'create' ? 'new' : 'edit')
            return [...list.filter(t => t.path !== path), { path, kind, plus: (old?.plus ?? 0) + n.plus, minus: (old?.minus ?? 0) + n.minus, at: Date.now(), agent: e.agentId }].slice(-200)
          })
        }
        if (e.tool === 'TaskCreate' || e.tool === 'TaskUpdate' || e.tool === 'TodoWrite') await changeTasks($, list => withTask(list, String(e.tool), { ...e }, ran.result))
      }
      return ran
    } finally {
      if (path !== undefined) await changeLive($, l => l.filter(x => x.id !== e.tool_use_id))
      await setAgent($, e.agentId, a => ({ ...a, tool: undefined }))
      if (CHANGES.has(e.tool)) await bumpRev($)
    }
  })

  // A new, cleared or resumed conversation starts with an empty board.
  on('session.end', { reason: 'clear' }, async ($, e, next) => { await reset($); return next(e) })
  on('session.load', async ($, e, next) => {
    const r = await next(e)
    if (r.skip === undefined) await reset($)
    return r
  })
}
