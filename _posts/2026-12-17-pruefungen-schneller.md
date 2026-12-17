---
title: "Warum ein Änderungsvorschlag jetzt schneller grün wird"
date: 2026-12-17 17:00:00 +0100
author: falko-richter
tags: [ifsmb-de]
linked: [/news/2026/12/13/fragen-und-kommentare/]
uuid: 85dd682a-673c-4cbe-bd52-e4f49eb1533e
---

Jede Änderung an dieser Website wird automatisch geprüft, bevor sie online geht. Das dauerte manchmal länger als nötig. Jetzt geht es schneller. Hier steht, warum – in einfachen Worten.

### Was wird geprüft?

Wer etwas auf ifsmb.de ändert, macht einen **Änderungsvorschlag** (auf GitHub heißt das „Pull Request“). Ein Computer bei GitHub baut dann die ganze Website einmal neu und schaut nach:

- Gehen alle Links?
- Hat jedes Foto eine Beschreibung?
- Ist in keinem Foto ein Ort gespeichert?
- Funktioniert das Kommentar-Formular noch?

Ist alles in Ordnung, wird der Vorschlag **grün**. Erst dann kann er übernommen werden.

### Was war das Problem?

Eine Prüfung dauerte etwa **eineinhalb bis drei Minuten**. Das ist nicht viel. Aber zwei Dinge haben Zeit verschwendet:

1. **Prüfungen, die niemand mehr braucht.** Wer im Formular auf der Website arbeitet, speichert oft mehrmals hintereinander. Jedes Mal startete eine neue Prüfung – und die alten liefen weiter. Einmal liefen so **10 Prüfungen in 3 Minuten** für denselben Vorschlag. Nur die letzte war wichtig.
2. **Ein Test, der vor allem wartete.** Das Kommentar-Formular hat einen Schutz gegen Spam: Eine Nachricht darf nicht schneller kommen als ein Mensch tippen kann. Der Test hat deshalb bei jedem Fall gewartet – zusammen etwa **20 Sekunden Warten**, ohne etwas zu tun.

### Was ist jetzt anders?

1. **Alte Prüfungen werden abgebrochen.** Kommt eine neue Änderung, hört die alte Prüfung sofort auf. Es läuft immer nur die, die zählt.
2. **Der Test wartet nicht mehr.** Er tut so, als wäre die Zeit schon vergangen. Er prüft trotzdem genau dieselben 66 Fälle. Statt etwa 25 Sekunden braucht er jetzt **etwa 7 Sekunden**.

### Und warum nicht nur die geänderten Seiten prüfen?

Das war auch eine Idee. Aber: Der Link-Check für **alle** über 700 Seiten dauert nur **2 Sekunden**. Die meiste Zeit geht für andere Dinge drauf – zum Beispiel, die Website überhaupt zu bauen. Und manchmal ändert eine kleine Datei das Aussehen von **allen** Seiten. Dann muss man sowieso alles prüfen. Deshalb prüfen wir weiter alles.

### Was kommt vielleicht noch?

Es gibt noch mehr Ideen, zum Beispiel Vorschaubilder nur einmal berechnen oder Tests gleichzeitig laufen lassen. Die stehen gesammelt in einer [Aufgabe auf GitHub](https://github.com/falkorichter/ifsmb.de/issues/529).

Übrigens: Auch der Kommentar-Server wird inzwischen automatisch aktualisiert und geprüft – mehr dazu im [Update zum Beitrag über Kommentare]({{ '/news/2026/12/13/fragen-und-kommentare/' | relative_url }}#update-2026-12-17).
