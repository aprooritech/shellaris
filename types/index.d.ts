/** A file Claude made or changed in this conversation. */
export type Touched = { path: string; kind: 'new' | 'edit'; plus: number; minus: number; at: number; agent?: string }

/** A file a model is writing right now: from the first streamed characters of the call to the tool's end. */
export type Live = { id: string; path: string; agent?: string }

/** One loop: `main` (Claude itself, always first) or a subagent, workflow agent or teammate. */
export type AgentNode = {
  id: string
  label: string
  type: string
  /** The agent that started it; absent for `main`, 'main' for its direct children. */
  parent?: string
  /** The workflow run it belongs to; such an agent has no transcript to open. */
  run?: string
  state: 'run' | 'done' | 'fail'
  start: number
  end?: number
  tokens: number
  calls: number
  /** The tool it is using right now, and what that is about; `doing` stays after the call as the last thing it did. */
  tool?: string
  doing?: string
}

/** A task of Claude's own list; `waits` are the ids of the tasks it depends on. */
export type Task = { id: string; title: string; state: 'open' | 'run' | 'done'; waits: string[]; owner?: string }

export type Tab = 'dateien' | 'gehirn' | 'chats' | 'konnektoren' | 'einstellungen'

// --- each part owns its own state below ---
/** What a line of a menu does; plain data, so it can wait in state. */
export type Act = { kind: 'command'; command: string; args: string } | { kind: 'git'; args: string[] } | { kind: 'neu' } | { kind: 'platz' } | { kind: 'modelle'; isOlder: boolean }
export type Item = { id: string; icon: string; name: string; note: string; isNow: boolean; act: Act }
export type Menu = 'leiste' | 'modell' | 'denken' | 'kontext' | 'usage' | 'git' | 'ordner'
export type Git = { branch: string; changed: number; ahead: number; behind: number; remote: string }
export type Usage = { percent: number; tokens: number; window: number; limits: { name: string; percent: number; resetsAt: number }[]; usd: number }
/** `git` is null outside a repository, 'fehlt' when git itself is not installed, 'gesperrt' where Claude may start no program, 'stumm' when it fails or takes too long. */
export type BarState = { menu: Menu | null; index: number; items: Item[]; model: string; folder: string; git: Git | null | 'fehlt' | 'gesperrt' | 'stumm'; usage: Usage; isUltra: boolean; isVoice: boolean; isCall: boolean }
/** Folders opened and closed by hand (the others open by themselves around changed files), and the file in the preview. */
export type FilesState = { open: string[]; shut: string[]; file: string | null; isDiff: boolean; isAll: boolean }
export type BrainState = { selected: string | null }
/** `all`: every project's chats, not only this folder's; `picked`: the chat whose buttons show; `tick` goes up when the list may have changed. */
export type ChatsState = { all: boolean; picked: string | null; tick: number }
/** Something Claude is connected to; `state` 'auth' waits for the person to sign in, 'off' is switched off. */
export type Plug = { server: string; name: string; group: 'claude' | 'plugins' | 'own'; state: 'on' | 'auth' | 'failed' | 'off'; tools: string[] }
/** `list` is null until the first look; `open` is the server whose tools show. */
export type PlugsState = { list: Plug[] | null; open: string | null }

/** A question of Claude's as the mod shows it, `step` counting through several. */
export type Question = { question: string; header: string; options: { label: string; description: string }[]; multiSelect: boolean }
export type AskState = { id: string; questions: Question[]; step: number; index: number; chosen: string[][] } | null

declare module 'claude-code' {
  interface PluginState {
    shellaris: {
      touched: Shaped<Touched[]>
      live: Shaped<Live[]>
      agents: Shaped<AgentNode[]>
      tasks: Shaped<Task[]>
      /** Goes up whenever files on disk may have changed. */
      rev: Shaped<number>
      /** How hard the main loop's last request asked the model to think. */
      effort: Shaped<string>
      panel: Shaped<{ tab: Tab }>
      bar: Shaped<BarState>
      files: Shaped<FilesState>
      brain: Shaped<BrainState>
      chats: Shaped<ChatsState>
      stecker: Shaped<PlugsState>
      ask: Shaped<AskState>
      /** The block of text Claude is writing right now; empty when none. */
      writing: Shaped<{ text: string; isFirst: boolean; row: string }>
      /** Goes up when the terminal's own settings were changed. */
      options: Shaped<number>
      /** The key of the panel's button that has the keys. */
      fokus: Shaped<string>
      /** Goes up when the panel opens or closes. */
      klappe: Shaped<number>
      /** What was typed and what stands below it, by the id of the mod's own row there. */
      typed: Shaped<Record<string, { text: string; under: string; extra: number; isCard: boolean }>>
    }
  }
}
