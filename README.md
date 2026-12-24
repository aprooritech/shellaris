<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
    <img src="docs/logo-light.svg" alt="Shellaris" width="600">
  </picture>
</p>

<p align="center">
  Turns Claude Code in your terminal into an app.<br>
  Buttons to click, agents you can watch, replies that are a pleasure to read.
</p>

<p align="center"><b>English</b> &nbsp;·&nbsp; <a href="README.de.md">Deutsch</a></p>

![Claude Code with Shellaris: a prompt goes in, five agents start and light up in a small galaxy at the top right, then the reply is drawn as a card with a table, bars and a checklist](docs/shellaris.webp)

## Install

Type this at the prompt of Claude Code in a terminal:

```
/plugin install shellaris --marketplace aprooritech/shellaris
```

1. Answer `y` to add the marketplace and press Enter for the user scope.
2. Type `/tui fullscreen` once. That turns on the buttons and the side panel.

Shellaris only changes how Claude Code looks and handles. Claude itself, your chats and your files stay as they are.

## Watch your agents work

When Claude shares out the work, every agent becomes a glowing point, with signals running between them. You see who does what, how long it has taken and who waits for whom. Pick a sphere, a galaxy or a brain.

![The network in the large view: six agents around Claude in the middle, with their names, what each one is doing and how long it has been at it](docs/network.webp)

Fold the side panel away and a small network stays in the corner of your chat.

## Replies you want to read

Tables, bars, curves, flow charts, checklists, notes and code with a copy button, drawn while Claude is still writing.

![Two replies as cards: one with a table, bars, a checklist and a tip, the other with a flow chart and a block of code](docs/replies.webp)

When Claude needs a decision from you, you get cards to choose from:

![Claude asks where dark mode should start and offers three cards to choose from](docs/question.webp)

## One bar for everything

Above the prompt you open new chats and see your model, how hard Claude thinks, context, usage, Git and folder. Click one to see more or to change it. At the far right are the microphone and the phone, for talking to Claude.

![The button bar with its menus opening one after the other: model, thinking, usage and Git](docs/bar.webp)

## Beside the chat

Besides the network, the side panel has four more parts:

- **Files**: what this chat created or changed. The file Claude is writing this moment lights up, and a click shows the changes.
- **Chats**: which chats are open and what they are doing, and earlier ones to go on with.
- **Connectors**: what Claude is connected to, which tools that brings, and what needs you to sign in.
- **Settings**: language, colours, backgrounds, and what is shown at all.

<p align="center">
  <img src="docs/files.webp" width="49%" alt="The files tab: a file being written lights up, below it what this chat changed and the project">
  <img src="docs/chats.webp" width="49%" alt="The chats tab: three open chats and an earlier one">
  <img src="docs/connectors.webp" width="49%" alt="The connectors tab: three connected servers with their tools, one out of reach">
  <img src="docs/settings.webp" width="49%" alt="The settings tab: language and colour theme">
</p>

## Several chats at once

Open a new chat to the right, below or in a tab, and move between them with Alt and the arrow keys. This needs Windows Terminal.

![Two chats side by side in one window](docs/chats-side-by-side.webp)

## Fifteen colour themes

![The fifteen colour themes, each shown as a star: Claude, Ocean, Forest, Violet, Rose, Neon, Mono, Sun, Night, Cherry, Mint, Nord, Vampire, Coffee and Lava](docs/themes.webp)

There are also nine moving backgrounds, three looks for messages, and six languages: English, German, Spanish, French, Portuguese and Chinese. All of it is in the settings, press F6.

## Keys

| Key | What happens |
| --- | --- |
| <kbd>F2</kbd> | Button bar: arrow keys move, Enter presses, Esc leaves it |
| <kbd>F3</kbd> <kbd>F4</kbd> <kbd>F5</kbd> <kbd>F6</kbd> <kbd>F7</kbd> | Files, network, chats, settings, connectors. The same key closes them again |
| <kbd>1</kbd> to <kbd>5</kbd> | Change the part of the side panel |
| <kbd>Alt</kbd> + arrow keys | Move between chats in split windows |
| <kbd>Alt</kbd> + <kbd>Shift</kbd> + arrow keys | Make a split window larger or smaller |

No F keys? Type `/shellaris files`, or `network`, `chats`, `connectors`, `settings`.

## Good to know

- You need a current Claude Code. Shellaris was made with 2.1.355 to 2.1.358.
- Built and tested on Windows 11 with Windows Terminal. On a Mac or Linux it should run too, without split chats and pictures, but nobody has tried it there yet.

<details>
<summary><b>More questions and answers</b></summary>

- **Buttons do not react, or there is no side panel?** Both need the fullscreen layout: `/tui fullscreen`. Back: `/tui classic`.
- **Where is the small network?** It needs a window at least 134 columns wide and a closed side panel.
- **Do model and thinking also count for new chats?** Yes, as with `/model` and `/effort`. Ultracode counts only for the running chat.
- **A command stands in the prompt after you pressed Right, Below or Tab?** Then Shellaris may not start programs in this folder itself, for example in background chats whose folder you have not trusted yet. Type `!` in front of it and press Enter, and the chat opens.
- **How do Claude's own parts take on the colours too,** such as frames and the loading line? In the settings under “Claude's own colours”, press “Like the colour theme” and pick “Shellaris” in the list once. The way back is in the same place.
- **What about chats that run on in the background?** They stand under “Open now”. Press one, then Right, Below or Tab.
- **Does Shellaris change my Windows Terminal?** Only if you change opacity or background picture in the settings. A copy from before the first change then lies beside its settings file (`settings.json.before-shellaris`).
- **Why does Claude sometimes ask in its own dialog?** That happens while your phone or the desktop app is connected, or when you do not answer for a minute and a half, so that the question reaches you there too.

</details>

## What Shellaris does on your computer

Shellaris sends nothing over the internet and collects nothing. All of it runs on your computer, and most of it only when you press something.

- **It changes the view.** It draws your messages, Claude's replies and Claude's questions itself. It hides lines that other mods put above the prompt; you get them back in the settings under “Everywhere” with “Lines of other mods”. If you have a status line of your own, the line with the keys stands in its place.
- **It gives Claude a hint.** A short text of about 260 tokens in the system prompt says that tables, charts and notes are drawn here. If you choose “Original” for the messages, it is left out.
- **It starts programs.** `git` reads the branch and the changes for the bar, and switches the branch or sets up Git only when you pick that in the menu. Windows Terminal opens when you want a chat to the right, below or in a tab. A file opens in the program your computer uses for it, on Windows through Explorer or PowerShell. PowerShell also reads pictures so that they can be shown in the terminal.
- **It writes files.** That is its own settings, the colour theme `~/.claude/themes/shellaris.json`, and the settings file of Windows Terminal, but that one only if you change opacity or background picture.

## Update or switch off

In a shell:

```
claude plugin update shellaris
claude plugin disable shellaris
claude plugin enable shellaris
```

---

<sub>The pictures show a demo project. Shellaris is an independent project, not made by Anthropic. [MIT license](LICENSE).</sub>
