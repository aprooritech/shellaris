<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
    <img src="docs/logo-light.svg" alt="Shellaris" width="600">
  </picture>
</p>

<p align="center">
  Macht aus Claude Code in deinem Terminal eine App.<br>
  Knöpfe zum Anklicken, Agents zum Zuschauen, Antworten, die man gern liest.
</p>

<p align="center"><a href="README.md">English</a> &nbsp;·&nbsp; <b>Deutsch</b></p>

![Claude Code mit Shellaris: Eine Frage wird getippt, fünf Agents starten und leuchten oben rechts in einer kleinen Galaxie auf, dann entsteht die Antwort als Karte mit Tabelle, Balken und Checkliste](docs/shellaris.webp)

## Installieren

Tippe das in Claude Code im Terminal ein:

```
/plugin install shellaris --marketplace aprooritech/shellaris
```

1. Bestätige mit `y` und drück dann Enter.
2. Gib einmal `/tui fullscreen` ein. Damit gehen die Knöpfe und die Seitenleiste an.

Shellaris startet auf Englisch. Mit F6 öffnest du die Einstellungen, dort stellst du ganz oben auf Deutsch um.

Der Mod ändert nur, wie Claude Code aussieht und sich bedienen lässt. Claude selbst, deine Chats und deine Dateien bleiben, wie sie sind.

## Sieh deinen Agents bei der Arbeit zu

Teilt Claude die Arbeit auf, wird jeder Agent zu einem leuchtenden Punkt, und zwischen den Punkten laufen Signale. Du siehst, wer was tut, wie lange schon und wer auf wen wartet. Als Form gibt es Kugel, Galaxie oder Gehirn.

![Das Netz in der großen Ansicht: sechs Agents rund um Claude in der Mitte, mit Namen, was jeder gerade tut und wie lange schon](docs/network.webp)

Klappst du die Seitenleiste ein, bleibt ein kleines Netz oben rechts in deinem Chat.

## Antworten, die man gern liest

Tabellen, Balken, Kurven, Ablaufdiagramme, Checklisten, Hinweise und Code mit Kopierknopf, schon während Claude noch schreibt.

![Zwei Antworten als Karten: eine mit Tabelle, Balken, Checkliste und Tipp, die andere mit Ablaufdiagramm und Code](docs/replies.webp)

Braucht Claude eine Entscheidung von dir, bekommst du Karten zum Auswählen:

![Claude fragt, wo der dunkle Modus anfangen soll, und zeigt drei Karten zur Auswahl](docs/question.webp)

## Eine Leiste für alles

Über dem Eingabefeld öffnest du neue Chats und siehst Modell, Denkaufwand, Kontext, Usage, Git und Ordner. Ein Klick zeigt mehr oder lässt dich wechseln. Ganz rechts sind Mikrofon und Telefon, um mit Claude zu sprechen.

![Die Knopfleiste, ihre Menüs öffnen sich nacheinander: Modell, Denkaufwand, Usage und Git](docs/bar.webp)

## Neben dem Chat

Außer dem Netz hat die Seitenleiste vier weitere Bereiche:

- **Dateien**: was dieser Chat angelegt oder geändert hat. Die Datei, die Claude gerade schreibt, leuchtet, und ein Klick zeigt die Änderungen.
- **Chats**: welche Chats offen sind und was sie tun, dazu frühere zum Weitermachen.
- **Konnektoren**: womit Claude verbunden ist, welche Werkzeuge das bringt und wo du dich noch anmelden musst.
- **Einstellungen**: Sprache, Farben, Hintergründe und was überhaupt zu sehen ist.

<p align="center">
  <img src="docs/files.webp" width="49%" alt="Der Bereich Dateien: Eine Datei, die gerade geschrieben wird, leuchtet, darunter steht, was dieser Chat geändert hat, und das Projekt">
  <img src="docs/chats.webp" width="49%" alt="Der Bereich Chats: drei offene Chats und ein früherer">
  <img src="docs/connectors.webp" width="49%" alt="Der Bereich Konnektoren: drei verbundene Server mit ihren Werkzeugen, einer nicht erreichbar">
  <img src="docs/settings.webp" width="49%" alt="Der Bereich Einstellungen: Sprache und Farbthema">
</p>

## Mehrere Chats auf einmal

Öffne einen neuen Chat rechts, darunter oder im Tab, und wechsle mit Alt und den Pfeiltasten hin und her. Dafür brauchst du Windows Terminal.

![Zwei Chats nebeneinander in einem Fenster](docs/chats-side-by-side.webp)

## 15 Farbthemen

![Die 15 Farbthemen, jedes als Stern: Claude, Ozean, Wald, Violett, Rose, Neon, Mono, Sonne, Nacht, Kirsche, Minze, Nord, Vampir, Kaffee und Lava](docs/themes.webp)

Dazu kommen neun bewegte Hintergründe, drei Arten von Nachrichten und sechs Sprachen: Englisch, Deutsch, Spanisch, Französisch, Portugiesisch und Chinesisch. Alles steht in den Einstellungen, drück F6.

## Tasten

| Taste | Was passiert |
| --- | --- |
| <kbd>F2</kbd> | Knopfleiste: Pfeiltasten bewegen, Enter drückt, Esc verlässt sie |
| <kbd>F3</kbd> <kbd>F4</kbd> <kbd>F5</kbd> <kbd>F6</kbd> <kbd>F7</kbd> | Dateien, Netz, Chats, Einstellungen, Konnektoren. Dieselbe Taste schließt wieder |
| <kbd>1</kbd> bis <kbd>5</kbd> | In der Seitenleiste den Bereich wechseln |
| <kbd>Alt</kbd> + Pfeiltasten | Zwischen Chats in geteilten Fenstern wechseln |
| <kbd>Alt</kbd> + <kbd>Umschalt</kbd> + Pfeiltasten | Ein geteiltes Fenster größer oder kleiner ziehen |

Keine F-Tasten? Gib `/shellaris dateien` ein, oder `netz`, `chats`, `konnektoren`, `einstellungen`.

## Gut zu wissen

- Du brauchst ein aktuelles Claude Code. Shellaris ist mit 2.1.355 bis 2.1.358 entstanden.
- Gebaut und getestet ist der Mod unter Windows 11 mit Windows Terminal. Auf Mac und Linux sollte er auch laufen, ohne geteilte Chats und Bilder, ausprobiert hat das aber noch niemand.

<details>
<summary><b>Weitere Fragen und Antworten</b></summary>

- **Die Knöpfe reagieren nicht, oder die Seitenleiste fehlt?** Beides braucht die Vollbild-Darstellung: `/tui fullscreen`. Zurück: `/tui classic`.
- **Wo ist das kleine Netz?** Es braucht ein Fenster mit mindestens 134 Spalten und eine geschlossene Seitenleiste.
- **Gelten Modell und Denkaufwand auch für neue Chats?** Ja, wie bei `/model` und `/effort`. Ultracode gilt nur für den laufenden Chat.
- **Nach einem Druck auf Rechts, Unten oder Tab steht ein Befehl im Eingabefeld?** Dann darf Shellaris in diesem Ordner selbst keine Programme starten, zum Beispiel in Hintergrund-Chats, deren Ordner du noch nicht freigegeben hast. Tipp ein `!` davor und drück Enter, dann öffnet sich der Chat.
- **Wie färben sich auch Claudes eigene Teile mit,** zum Beispiel Rahmen und Ladezeile? In den Einstellungen unter „Claudes eigene Farben“ auf „Wie das Farbthema“ drücken und in der Liste einmal „Shellaris“ wählen. Zurück geht es an derselben Stelle.
- **Was ist mit Chats, die im Hintergrund weiterlaufen?** Sie stehen unter „Gerade offen“. Antippen, dann Rechts, Unten oder Tab.
- **Ändert Shellaris mein Windows Terminal?** Nur wenn du in den Einstellungen Durchsichtigkeit oder Hintergrundbild änderst. Neben der Einstellungsdatei liegt dann eine Kopie von vor der ersten Änderung (`settings.json.before-shellaris`).
- **Warum fragt Claude manchmal in seinem eigenen Dialog?** Das passiert, wenn dein Handy oder die Desktop-App verbunden ist oder du anderthalb Minuten nicht antwortest. So kommt die Frage auch dort an.

</details>

## Was Shellaris auf deinem Computer macht

Shellaris verschickt nichts ins Internet und sammelt nichts. Alles läuft auf deinem Computer, und das meiste davon erst, wenn du etwas drückst.

- **Es ändert die Ansicht.** Deine Nachrichten, Claudes Antworten und Claudes Fragen zeichnet es selbst. Zeilen, die andere Mods über das Eingabefeld setzen, blendet es aus; in den Einstellungen holst du sie unter „Überall“ mit „Zeilen anderer Mods“ zurück. Hast du eine eigene Statuszeile, steht dort stattdessen die Zeile mit den Tasten.
- **Es gibt Claude einen Hinweis.** Ein kurzer Text von etwa 260 Tokens im Systemprompt sagt, dass Tabellen, Diagramme und Hinweise hier gezeichnet werden. Wählst du bei den Nachrichten „Original“, fällt er weg.
- **Es startet Programme.** `git` liest für die Leiste den Branch und die Änderungen. Den Branch wechseln oder Git einrichten tut es nur, wenn du das im Menü auswählst. Windows Terminal öffnet sich, wenn du einen Chat rechts, darunter oder im Tab willst. Eine Datei öffnet sich im Programm, das dein Computer dafür nimmt, unter Windows über den Explorer oder PowerShell. PowerShell liest auch Bilder ein, damit das Terminal sie zeigen kann.
- **Es schreibt Dateien.** Das sind die eigenen Einstellungen, das Farbthema `~/.claude/themes/shellaris.json` und die Einstellungsdatei von Windows Terminal, diese aber nur, wenn du Durchsichtigkeit oder Hintergrundbild änderst.

## Aktualisieren oder ausschalten

In einer Shell:

```
claude plugin update shellaris
claude plugin disable shellaris
claude plugin enable shellaris
```

---

<sub>Die Bilder zeigen ein Beispielprojekt und die englische Oberfläche. Shellaris ist ein unabhängiges Projekt und nicht von Anthropic. [MIT-Lizenz](LICENSE).</sub>
