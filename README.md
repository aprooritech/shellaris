# Shellaris for Claude Code

[Deutsch](README.de.md)

Turns the Claude CLI into an app. The mod only changes how Claude Code looks and handles in the terminal. Claude itself, your chats and your files stay as they are.

## Install

At the prompt of Claude Code in a terminal:

```
/plugin install shellaris --marketplace aprooritech/shellaris
```

Answer `y` to add the marketplace and press Enter for the user scope. Then type `/tui fullscreen` once, for buttons you can click and the side panel.

From a shell the same goes with `claude plugin install shellaris --marketplace aprooritech/shellaris`.

You need a current Claude Code (made with 2.1.355 to 2.1.358). Built and tested on Windows 11 with Windows Terminal; on a Mac or Linux it should run too, without split chats and pictures, but nobody has tried it there yet.

## What there is

- **Button bar** above the prompt: new chat, a chat to the right, below or in a tab, files, network, chats, connectors, settings. Below it the model (older ones too), how hard Claude thinks (Ultracode too), context, usage (how much of your limit is gone), Git and folder, and at the far right one button for the microphone (voice input on or off) and the phone (call Claude, press again to hang up); a wave runs beside whichever is on. A click opens a menu to change it.
- **Files**: where you are, what this chat created or changed, and the file Claude is writing this moment lights up. A click shows the changes.
- **Network**: every agent as a glowing point in a living network, with signals between them. Below it stands who does what, who waits for whom and which task depends on which. Fold the side panel away with » and a small network stays at the top right (from 134 columns on). There too you see every agent at work and what it does; your messages move beside it, so nothing covers it.
- **Chats**: which chats are open and what they do, and earlier ones to go on with, here or beside this one.
- **Connectors**: what Claude is connected to (claude.ai, plugins, your own servers), which of them need you to sign in or do not answer, and the tools each one brings. “Manage” opens Claude's own list to sign in, switch off and on.
- **Replies as cards**, already while Claude writes: your messages as bubbles, typed commands as small round buttons, Claude's text as cards, with tables, checklists, notes, code with a copy button, bars, curves, columns, flow charts and pictures.
- **Questions as cards** when Claude wants to know something from you.
- **Settings**: six languages (English, German, Spanish, French, Portuguese, Chinese), 15 colour themes, nine moving backgrounds, the look of messages (filled cards, light frames or Claude's original), the kind of network, opacity and picture of the terminal window, and what is shown at all.

## Keys

| Key | What happens |
| --- | --- |
| F2 | Button bar: arrow keys move, Enter presses, Esc leaves it |
| F3, F4, F5, F6, F7 | Files, network, chats, settings, connectors: arrow keys move (while the prompt is empty), Enter opens, the same key closes |
| 1 to 5 | change the part of the side panel. In the large view of the network use the arrow keys and Enter, and go back with Esc or “Small” |
| Alt + arrow keys | move between chats in split windows |
| Alt + Shift + arrow keys | make a split window larger or smaller |

Without F keys: `/shellaris`, `/shellaris files`, `/shellaris network`, `/shellaris chats`, `/shellaris connectors`, `/shellaris settings`.

## Good to know

- Clicking, and the side panel beside the chat, need the fullscreen layout: `/tui fullscreen`. Back: `/tui classic`.
- Split chats need Windows Terminal, pictures in the terminal need Windows.
- Model and thinking also apply to new chats, as with `/model` and `/effort`; Ultracode only to the running one.
- If a command stands in the prompt after you pressed Right, Below or Tab, the mod may not start programs in this folder itself (that is so in background chats whose folder you have not trusted yet). Type `!` in front of it and press Enter, and the chat opens.
- To colour Claude's own parts too (frames, side panel, loading line): Settings, “Claude's own colours”, press “Like the colour theme” and pick “Shellaris” in the list once. The way back is in the same place.
- Chats that run on in the background stand under “Open now”. Press one, then Right, Below or Tab.
- Opacity and background picture change the settings file of Windows Terminal. A copy from before the first change lies beside it (`settings.json.before-shellaris`).
- While your phone or the desktop app is connected to the chat, or when you do not answer for a minute and a half, Claude asks in its own dialog again, so that the question reaches you there too.

## Switching it off

`claude plugin disable shellaris` turns the mod off, `claude plugin enable shellaris` turns it on again, `claude plugin update shellaris` fetches a newer version.
