// What the parts share. The engine only follows an atom inside the file that makes it, so each has a reader and a changer here,
// written as function declarations because it follows $ past an import into nothing else.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { AgentNode, Live, Tab, Task, Touched } from '../types'

const klappe = atom({ plugin: 'shellaris', key: 'klappe' } as const, 0, { shape: 'klappe-1' })
/** For what shows only while the panel is folded away: read it to draw again whenever that changes. */
export function readFold($: EngineInterface) { return read($, klappe) }
export function folded($: EngineInterface) { return update($, klappe, n => n + 1) }

/** True while Claude's question stands where the bar else is. */
export let isAsking = false
export function setAsking(value: boolean) { isAsking = value }

export const MAIN: AgentNode = { id: 'main', label: 'Claude', type: 'main', state: 'done', start: 0, tokens: 0, calls: 0 }

const touched = atom({ plugin: 'shellaris', key: 'touched' } as const, [], { shape: 'touched-1' })
export function readTouched($: EngineInterface) { return read($, touched) }
export function changeTouched($: EngineInterface, fn: (v: Touched[]) => Touched[]) { return update($, touched, fn) }

const live = atom({ plugin: 'shellaris', key: 'live' } as const, [], { shape: 'live-1' })
export function readLive($: EngineInterface) { return read($, live) }
export function changeLive($: EngineInterface, fn: (v: Live[]) => Live[]) { return update($, live, fn) }

const agents = atom({ plugin: 'shellaris', key: 'agents' } as const, [MAIN], { shape: 'agents-1' })
export function readAgents($: EngineInterface) { return read($, agents) }
export function changeAgents($: EngineInterface, fn: (v: AgentNode[]) => AgentNode[]) { return update($, agents, fn) }

const tasks = atom({ plugin: 'shellaris', key: 'tasks' } as const, [], { shape: 'tasks-1' })
export function readTasks($: EngineInterface) { return read($, tasks) }
export function changeTasks($: EngineInterface, fn: (v: Task[]) => Task[]) { return update($, tasks, fn) }

const rev = atom({ plugin: 'shellaris', key: 'rev' } as const, 0, { shape: 'rev-1' })
export function readRev($: EngineInterface) { return read($, rev) }
export function bumpRev($: EngineInterface) { return update($, rev, n => n + 1) }

const effort = atom({ plugin: 'shellaris', key: 'effort' } as const, '', { shape: 'effort-1' })
export function readEffort($: EngineInterface) { return read($, effort) }
export function setEffort($: EngineInterface, level: string) { return update($, effort, () => level) }

const panel = atom({ plugin: 'shellaris', key: 'panel' } as const, { tab: 'dateien' }, { shape: 'panel-1' })
export async function readTab($: EngineInterface): Promise<Tab> { return (await read($, panel)).tab }
export function setTab($: EngineInterface, tab: Tab) { return update($, panel, () => ({ tab })) }
