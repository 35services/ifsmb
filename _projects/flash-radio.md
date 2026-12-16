---
title: "Flash Radio – ein Sender, der seine Musik selbst macht"
summary: Während ein Lied läuft, entsteht schon das nächste. Ein Experiment mit KI-Musik, Berliner Nachrichten und einem alten ThinkPad als Radio.
status: aktuell
personal: true
start: 2026-12-14
period: seit Dezember 2026
event_tag: flash-radio
tags: [flash-radio, musik, ki, linux, radio]
team: [alexander-riedel]
related: [monocell]
links:
  - title: Flash Radio auf GitHub
    url: https://github.com/3p1cball-code/flash-radio
    category: link
image: /assets/images/projekte/flash-radio/01.jpg
social_media_preview_image: /assets/images/projekte/flash-radio/01-social.jpg
uuid: 7cbb75d2-d8ee-4ee6-81ff-2f4869386b74
theme: augenrahmen
---

Ich wollte morgens auf Play drücken und einen Trance-Mix hören, wie er Anfang der 2000er im Radio lief. Mit einer kleinen Extrabedingung: Die Stücke sollte es vor dem Einschalten noch gar nicht geben.

Für den ersten Versuch hier habe ich mir einen Sonnenaufgang über Berlin gewünscht. Ein einfaches Klaviermotiv soll zu einer breiten Synthesizer-Melodie anwachsen. Daraus wurde **„Morgenrot über Kreuzberg“**.

![Morgenrot über Kreuzberg – 30 Sekunden instrumentaler Trance](/assets/dateien/projekte/flash-radio/trance.mp3)

## Wie weit darf der Sender abschweifen?

Im Player wähle ich ein Sprachmodell aus OpenCode und beschreibe, was ich hören möchte. Das Modell schreibt Titel, Klangbeschreibung und gegebenenfalls den Liedtext. ACE Music V1 Flash macht daraus auf der Grafikkarte die Musik.

Der Regler **Varianz** bestimmt, wie eng sich der Sender an die Vorgabe hält. Bis zur Mitte bleibt er im gewählten Genre. Darüber mischen sich zunehmend andere Stile ein. Bei vollem Ausschlag wechselt das Genre mit jedem Stück. Fest eingestelltes Tempo, Länge und Gesang bleiben Vorgaben.

Für **„Krugkapitän“** lautete der Wunsch: Ska, Reggae, Trompeten, schneller Offbeat und deutscher Gesang.

![Krugkapitän – 25 Sekunden Ska mit deutschem Gesang](/assets/dateien/projekte/flash-radio/krugkapitaen.mp3)

## Und jetzt die Nachrichten

Das kniffligste Problem war die Stille zwischen zwei Liedern. Wenn auf einen kurzen Titel ein langer folgte, war der zweite manchmal noch nicht fertig. Jetzt produziert der Sender zwei Stücke auf Vorrat. Sobald beide bereitliegen, ist Zeit für die Nachrichten.

Die Musik wird leiser, die Erkennungsmelodie setzt ein und Kerstin übernimmt. Für die endgültige Fassung hat die erste Hälfte des Jingles gereicht.

![Die Kennung der Flash News mit der Anmoderation von Kerstin](/assets/dateien/projekte/flash-radio/flash-news.mp3)

Kerstin und Thorsten sind zwei feste deutsche Stimmen aus Piper. Ihr Manuskript entsteht aus Meldungen der [Tagesschau](https://www.tagesschau.de/) und Wetterdaten von [Open-Meteo](https://open-meteo.com/) für Berlin und Umgebung. Der Sender merkt sich für 24 Stunden, welche Meldungen schon gelaufen sind. Gibt es nichts Neues, spielt er weiter Musik. Die Zusammenfassungen sind automatisch erstellt und nicht redaktionell geprüft.

## Ein ThinkPad als Küchenradio

Auf dem alten ThinkPad X61s reichen ein paar Zeilen Text und ein Balkenspektrum. Die App für [Monocell](/projects/monocell/) empfängt denselben MP3-Stream wie der Browser. Mit der Leertaste starte ich die Wiedergabe, mit den Pfeiltasten ändere ich Genre und Varianz. Die Rechenarbeit bleibt auf den anderen Rechnern.

![Der Monocell-Player mit Live-Spektrum, Modellwahl und Varianzregler bei 40 Prozent](/assets/images/projekte/flash-radio/02.jpg)
{: .gallery}

Flash Radio läuft bei mir im Heimnetz. Wer einen eigenen Sender bauen möchte, findet den [Quellcode mit englischer Anleitung, beiden Playern und den Jingles auf GitHub](https://github.com/3p1cball-code/flash-radio).
