---
title: "augenrahmen-Reels: So entsteht ein Insta-Reel in sechs Schritten"
date: 2026-12-16 12:00:00 +0100
author: alexander-riedel
personal: true
tags: [augenrahmen]
linked: [/projects/augenrahmen/]
links:
  - title: "augenrahmen.de"
    url: https://augenrahmen.de/
    category: link
social_media_preview_image: /assets/images/news/augenrahmen-reel-pipeline/00-social.jpg
uuid: d2b55124-a929-4180-bc09-e8ff59aa1576
theme: augenrahmen
---

Für [augenrahmen]({{ '/projects/augenrahmen/' | relative_url }}) entstehen kurze vertikale Videos für Instagram. Das jüngste ist „Drei Maulwürfe – Cheers!“: 35 Sekunden, drei gehäkelte Maulwürfe, ein schiefgehendes Prost und am Ende passende Brillen von [augenrahmen.de](https://augenrahmen.de/).

![Titelbild: links der Schriftzug „So entsteht ein Insta-Reel – die Pipeline in sechs Schritten“, rechts das Schlussbild des fertigen Reels mit AUGENRAHMEN-Schriftzug, einer schwarz-weißen Brille und augenrahmen.de](/assets/images/news/augenrahmen-reel-pipeline/00.jpg)
{: .gallery}

Der Weg dorthin ist kein einzelner KI-Prompt, sondern eine feste Pipeline aus sechs Stufen. Jede Stufe endet mit einer Freigabe; erst dann geht es weiter. Vorher sind so schon der Eule-Short und das Hammerhai-Reel entstanden. Der folgende Projekt- und Pipeline-Überblick zeigt, was in welchem Schritt passiert und welche Werkzeuge im Spiel sind.

![Infografik „Die Pipeline: von der Idee zum fertigen Reel“ mit sechs Schritten: Story & Shotlist, Figuren & Referenzen, Playblast in Blender, Vorschnitt, KI-Szene mit Higgsfield und Endschnitt & QC](/assets/images/news/augenrahmen-reel-pipeline/01.jpg)
{: .gallery}

## Ein Projektordner, eine Shotlist

Jedes Reel ist ein eigenes Projekt mit durchnummerierten Ordnern von `00-briefing` bis `09-final`. Die beiden zentralen Dateien sind `DREHBUCH.md` für Story, Figuren, Musik und das Log aller Versionen sowie `shotlist.json` für die technische Beschreibung. In der Shotlist steht je Szene, wie lange sie dauert, welcher Playblast und welcher fertige Clip dazugehören, welche Referenzbilder und welcher Prompt verwendet werden und welche Texte wann erscheinen.

Die Shotlist ist die einzige Quelle für alle Schnittstufen: `arvideo.py` erzeugt daraus den Vorschnitt, das Paket für die KI und den Endschnitt. Wer eine Dauer, einen Text oder eine Referenz ändert, ändert sie in der Shotlist – nicht in drei verschiedenen Videos.

## 1. Story und Shotlist

Am Anfang steht die Idee. Story und Shotlist entstehen gemeinsam: Was passiert in welcher Sekunde, wo sitzt der Hook, welche Figuren und welches Produkt kommen vor, welche Texte stehen auf dem Bild? Die Story wird mit Zeitcodes geschrieben, damit Timing und Schnitt von Anfang an klar sind. Texte sind englisch, einzeilig und auf die Handlung getaktet; sie stehen weder über Gesichtern noch über der Brille.

![Auszug aus DREHBUCH.md mit Zeitcodes der Story und daneben shotlist.json mit Szenen, Dauer, Pfaden zu Playblast und finalem Clip, Referenzbildern und Texten für das Reel „Drei Maulwürfe – Cheers!“](/assets/images/news/augenrahmen-reel-pipeline/02.jpg)
{: .gallery}

## 2. Figuren und Referenzen

Die Figuren sind handgemachte Filzpuppen. Für „Cheers!“ sind es drei Maulwürfe – Senf, Salbei und Rost. Neue Figuren entstehen zuerst lokal mit Z-Image in ComfyUI; Alex wählt aus den Entwürfen. Die gewählte Figur und ihre Varianten werden anschließend mit Ideogram oder Nano Banana verfeinert: Brillen aufsetzen, Farben anpassen, Posen ändern. Das Produkt muss exakt stimmen, deshalb sind die Brillen echte augenrahmen-Designs. Freigegebene Figuren und Umgebungen wandern in eine Referenzbibliothek und werden in den nächsten Videos wiederverwendet.

![Zwei Filzfigurenbilder im Vergleich: links die drei Maulwürfe Senf, Salbei und Rost als Entwurf ohne Brille, rechts dieselben drei mit passenden Brillen in Gelb, Grün und Orange](/assets/images/news/augenrahmen-reel-pipeline/03.jpg)
{: .gallery}

## 3. Playblast in Blender

Bevor das KI-Modell Pixel erzeugt, wird die Bewegung in Blender gebaut – per Skript über MCP auf der Workstation. Die Figuren sind dort absichtlich grobe Platzhalter aus Primitiven in Grundfarben, das Set ist Low-Poly; nur die Brille ist das echte Mesh. Der Playblast, ein einfacher Viewport-Render, legt Kamera, Blickrichtung, Bewegung und Timing fest. Jede Einstellung bekommt einen eigenen Clip in der geplanten Länge. Vor dem KI-Lauf prüft ein Skript Sichtlinie und Kameraabstand, und ein Blick auf erstes, mittleres und letztes Bild zeigt, ob alles Wichtige von Anfang an zu sehen ist. Was dort fehlt, erfindet das Modell sonst später mitten im Clip.

![Drei Frames aus dem Playblast in Blender: grobe Proxy-Maulwürfe mit Brillen aus Draht an einem runden Tisch in einer Bierhöhle; die Kamera fährt von links an die Front](/assets/images/news/augenrahmen-reel-pipeline/04.jpg)
{: .gallery}

## 4. Vorschnitt mit Musik

Aus den Playblasts, Musik und Texten entsteht der Vorschnitt. `arvideo.py vorschnitt` setzt oben eine Kopfzeile mit Szene, Nummer, Dauer und Modell, unten eine Leiste mit den Referenzbildern, die die KI-Szene später sehen soll. Die Musik kommt von ACE Music V1 Flash auf der Workstation: mehrere Seeds, Auswahl durch Alex, der Beat wird auf den wichtigsten Schnitt gelegt. Der Vorschnitt ist die Arbeitsfassung zum Kommentieren – v1, v2, v3, jede Änderung mit einer Zeile im `DREHBUCH.md`. Erst wenn Alex den Vorschnitt freigibt, wird es teuer.

![Vorschnittbild mit Kopfzeile „BARFAHRT · 1/17 · 5,5 s · HappyWan“, Beschreibung, Playblast-Szene und unten einer Leiste mit Referenzbildern für Higgsfield](/assets/images/news/augenrahmen-reel-pipeline/05.jpg)
{: .gallery}

## 5. KI-Szene mit Higgsfield

Für die fertigen Szenen geht pro Einstellung ein eigener Job an Higgsfield mit dem Modell HappyWan – ausschließlich in 720p. Der Playblast dient als Bewegungsreferenz, die relevanten Bilder als Stil- und Identitätsreferenz; Startframes oder Keyframes werden keine erzeugt. Der englische Prompt beschreibt Referenzrollen, Blickwinkel, Aktion mit Sekundenmarken und Endpose, ohne Schnitte und ohne Schrift. Vor jedem Lauf nennt der Agent die Credits und wartet auf Freigabe. Die Rohclips werden als 720p-Vergleich neben den Clay-Clip gelegt; Alex wählt den Take aus. Nur der Gewinner wird lokal mit Kandinsky Video SR auf 1080 × 1920 hochskaliert – drei 720p-Varianten sind günstiger als drei Korrekturrunden in 1080p.

![Vergleichsbild: links der Playblast mit groben Clay-Figuren, rechts der rohe HappyWan-Take in 720p mit Filztextur, warmem Licht und Holztischen](/assets/images/news/augenrahmen-reel-pipeline/06.jpg)
{: .gallery}

## 6. Endschnitt und Export

Im Endschnitt kommen die KI-Szenen, echte Aufnahmen, Musik, Texte und Logos zusammen. `arvideo.py final` baut das Bild segmentweise und mischt den Ton als einen durchgehenden PCM-Mix – so entstehen keine AAC-Nähte, die im fertigen Video als Ruckler hörbar wären. Am Ende stehen zwei Fassungen: für Reels mit „augenrahmen.de“ im Schlussbild und für Stories ohne URL, weil dort ein Link-Sticker sitzt. Vor der Übergabe läuft die Qualitätskontrolle: Bild und Ton gleich lang, 30 fps, Summe der Szenen stimmt, Lautheit um −14 LUFS, Decode-Test und ein Kachelbild mit einem Frame je Szene.

![Kachelbild mit zwölf Frames aus dem fertigen 35-Sekunden-Reel: Maulwürfe beim Anstoßen, Trinken, Scannen, die Software-Schritte Measure, Design, Unfold, Finish, Print, Hinge und Share und das Schlussbild mit augenrahmen.de](/assets/images/news/augenrahmen-reel-pipeline/07.jpg)
![Schlussbild des fertigen Reels: schwarzer Hintergrund, AUGENRAHMEN-Schriftzug, eine schwarz-weiße Brille und darunter augenrahmen.de](/assets/images/news/augenrahmen-reel-pipeline/08.jpg)
{: .gallery}

## Was sich bewährt hat

- **Erst Take, dann Upscale:** 720p-Rohclips vergleichen und erst den Gewinner hochskalieren.
- **Fehlendes im ersten Bild wird nicht nachgeliefert:** Was im Playblast fehlt, gehört in Blender geändert – nicht in den Prompt.
- **Der Playblast darf hässlich sein:** Er liefert nur Bewegung und Timing; den Look machen Referenzbilder und KI.
- **Ein durchgehender Ton-Mix:** Stumme Bildsegmente und ein PCM-Mix am Ende vermeiden Ton-Ruckler an den Schnittstellen.
- **Eine Shotlist für alles:** Vorschnitt, KI-Paket und Endschnitt lesen dieselbe Datei.

Das Wichtigste ist nicht das Modell, sondern die Reihenfolge: erst Story und Timing, dann Looks, dann Pixel.
