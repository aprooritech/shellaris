# Shellaris für Claude Code

[English](README.md)

Macht das Claude CLI zur App. Der Mod ändert nur, wie Claude Code im Terminal aussieht und sich bedienen lässt. Claude selbst, deine Chats und deine Dateien bleiben, wie sie sind.

## Installieren

Im Eingabefeld von Claude Code im Terminal:

```
/plugin install shellaris --marketplace aprooritech/shellaris
```

Mit `y` bestätigen und Enter drücken. Danach einmal `/tui fullscreen` eingeben, dann gehen anklickbare Knöpfe und die Seitenleiste. Die Sprache stellst du in den Einstellungen (F6) um.

Nötig ist ein aktuelles Claude Code (gebaut mit 2.1.355 bis 2.1.358). Gebaut und getestet ist der Mod unter Windows 11 mit Windows Terminal. Auf Mac und Linux sollte er auch laufen, ohne geteilte Chats und Bilder, ausprobiert hat das aber noch niemand.

## Was es gibt

- **Knopfleiste** über dem Eingabefeld: neuer Chat, Chat rechts daneben, darunter oder im Tab, Dateien, Netz, Chats, Konnektoren, Einstellungen. Darunter Modell (auch ältere), Denkaufwand (auch Ultracode), Kontext, Usage (wie viel von deinem Limit verbraucht ist), Git und Ordner, ganz rechts in einem gemeinsamen Knopf das Mikrofon (Spracheingabe an oder aus) und das Telefon (Claude anrufen, noch einmal legt auf); ist etwas an, fließt daneben eine Welle. Ein Klick öffnet ein Menü zum Wechseln.
- **Dateien**: wo du gerade bist, was dieser Chat angelegt oder geändert hat, und die Datei, die Claude in diesem Moment schreibt, leuchtet. Ein Klick zeigt die Änderungen.
- **Netz**: alle Agents als leuchtende Punkte in einem lebenden Netz, mit Signalen zwischen ihnen. Darunter steht, wer was tut, wer auf wen wartet und welche Aufgabe von welcher abhängt. Klappst du die Seitenleiste mit » ein, schwebt ein kleines Netz oben rechts weiter mit (ab 134 Spalten Breite). Auch dort siehst du jeden laufenden Agent und was er tut; deine Nachrichten rücken daneben, damit nichts davor liegt.
- **Chats**: welche Chats gerade offen sind und was sie tun, und frühere zum Weitermachen, hier oder daneben.
- **Konnektoren**: womit Claude verbunden ist (claude.ai, Plugins, eigene Server), was davon eine Anmeldung braucht oder nicht antwortet, und welche Werkzeuge jeder mitbringt. „Verwalten“ öffnet Claudes eigene Liste zum Anmelden, Aus- und Einschalten.
- **Antworten als Karten**, schon während Claude schreibt: deine Nachrichten als Blase, getippte Befehle als kleiner runder Knopf, Claudes Text als Karte, dazu Tabellen, Checklisten, Hinweiskarten, Code mit Kopierknopf, Balken, Kurven, Spalten, Ablaufdiagramme und Bilder.
- **Fragen als Karten**, wenn Claude etwas von dir wissen will.
- **Einstellungen**: sechs Sprachen (Englisch, Deutsch, Spanisch, Französisch, Portugiesisch, Chinesisch), 15 Farbthemen, neun bewegte Hintergründe, Aussehen der Nachrichten (gefüllte Karten, leichte Rahmen oder Claudes Original), Art des Netzes, Hintergrund, Durchsichtigkeit und Bild des Terminalfensters, und was überhaupt zu sehen ist.

## Tasten

| Taste | Was passiert |
| --- | --- |
| F2 | Knopfleiste: Pfeiltasten bewegen, Enter drückt, Esc verlässt sie |
| F3, F4, F5, F6, F7 | Dateien, Netz, Chats, Einstellungen, Konnektoren: Pfeiltasten bewegen (wenn das Eingabefeld leer ist), Enter öffnet, dieselbe Taste schließt wieder |
| 1 bis 5 | in der Seitenleiste zwischen den Bereichen wechseln. In der großen Ansicht des Netzes gehen dafür Pfeiltasten und Enter, zurück geht es mit Esc oder „Klein“ |
| Alt + Pfeiltasten | zwischen Chats in geteilten Fenstern wechseln |
| Alt + Umschalt + Pfeiltasten | ein geteiltes Fenster größer oder kleiner ziehen |

Ohne F-Tasten: `/shellaris`, `/shellaris dateien`, `/shellaris netz`, `/shellaris chats`, `/shellaris konnektoren`, `/shellaris einstellungen`.

## Gut zu wissen

- Klicken und die Seitenleiste neben dem Chat brauchen die Vollbild-Darstellung: `/tui fullscreen`. Zurück: `/tui classic`.
- Geteilte Chats brauchen Windows Terminal, Bilder im Terminal brauchen Windows.
- Modell und Denkaufwand gelten wie bei `/model` und `/effort` auch für neue Chats, Ultracode nur für den laufenden.
- Steht nach einem Druck auf Rechts, Unten oder Tab ein Befehl im Eingabefeld, darf der Mod in diesem Ordner selbst keine Programme starten (das ist so in Hintergrund-Chats, deren Ordner du noch nicht freigegeben hast). Tipp ein `!` davor und drück Enter, dann öffnet sich der Chat.
- Damit sich auch Claudes eigene Teile (Rahmen, Seitenleiste, Ladezeile) mitfärben: Einstellungen, „Claudes eigene Farben“, „Wie das Farbthema“ drücken und in der Liste einmal „Shellaris“ wählen. Zurück geht es an derselben Stelle.
- Chats, die im Hintergrund weiterlaufen, stehen unter „Gerade offen“. Antippen, dann Rechts, Unten oder Tab.
- Durchsichtigkeit und Hintergrundbild ändern die Einstellungsdatei von Windows Terminal. Daneben liegt sie so, wie sie vor der ersten Änderung war (`settings.json.before-shellaris`).
- Ist dein Handy oder die Desktop-App mit dem Chat verbunden, oder antwortest du anderthalb Minuten nicht, fragt Claude wieder über seinen eigenen Dialog. So kommt die Frage auch dort an.

## Ausschalten

`claude plugin disable shellaris` schaltet den Mod ab, `claude plugin enable shellaris` wieder an, `claude plugin update shellaris` holt eine neuere Fassung.
