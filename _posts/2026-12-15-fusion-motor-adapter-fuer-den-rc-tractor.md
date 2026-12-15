---
title: "Der Motor passt nicht – Opa Andi hat schon Adapter konstruiert"
date: 2026-12-15 20:30:00 +0100
author: [opa-andi, falko-richter]
personal: true
tags: [rc-tractor-professorboots, rc-modellbau]
linked: [/projects/rc-tractor-professorboots/, /news/2026/12/02/elektronik-fuer-den-rc-tractor-bestellt/]
social_media_preview_image: /assets/images/news/fusion-motor-adapter-fuer-den-rc-tractor/01-social.jpg
uuid: 097c9a3d-9af4-4691-82c3-f629b5dca454
---

Für den [RC Tractor]({{ '/projects/rc-tractor-professorboots/' | relative_url }}) soll der **Hobbywing Quicrun Fusion SE** als Antrieb rein ([bestellt war er schon]({{ '/news/2026/12/02/elektronik-fuer-den-rc-tractor-bestellt/' | relative_url }})). [Opa Andi]({{ '/team/opa-andi/' | relative_url }}) hat nachgemessen – und schreibt:

> Der Fusion SE-Motor passt nicht zum Tractor von Prof. Boots: Die Bohrungen für die Motorbefestigung haben nur 26 mm (Boots: 31 mm) Abstand und die Motorwelle ist nur 3 mm (Boots: 6 mm) stark.

| | Fusion SE | RC Tractor (ProfessorBoots) |
|---|---|---|
| Abstand der Befestigungsbohrungen | 26 mm | 31 mm |
| Motorwelle | 3 mm | 6 mm |

Gleich dazu hat er schon etwas entwickelt: angepasste Teile auf Basis der Originalteile des Traktors, konstruiert in **[Layerling](https://layerling.com/)** – einem einfachen 3D-CAD-Programm für den 3D-Druck, Open Source ([Quellcode auf GitHub](https://github.com/henmedia/layerling), AGPL-3.0).

![Opa Andis Projekt „BootsFusion“ im 3D-Editor von Layerling (layerling.com, Version 1.203.0): auf der Arbeitsfläche das orangefarbene Ritzel, dahinter in Blau Motorhalterung, Hinterachse und Hinterrad, daneben ein Lineal; oben die Werkzeugleiste mit Bereichen wie Shapes, Combine, Mirror & Pattern, Split & Shape und Edges & Walls](/assets/images/news/fusion-motor-adapter-fuer-den-rc-tractor/01.jpg)
{: .gallery}

## Motorhalterung mit 26-mm-Lochbild

Aus `3-motor-mount` des Originals – mit den Bohrungen für den Fusion SE.

![Motorhalterung für den Fusion SE (FusionBootsMotorMount)](/assets/dateien/news/fusion-motor-adapter-fuer-den-rc-tractor/fusion-boots-motor-mount.3mf)

## Ritzel für die 3-mm-Welle

Aus `8-pinion-gear` – mit Bohrung für die dünnere Motorwelle.

![Ritzel für die 3-mm-Welle des Fusion SE (FusionBootsRitzel)](/assets/dateien/news/fusion-motor-adapter-fuer-den-rc-tractor/fusion-boots-ritzel.3mf)

## Längere Hinterachse und Hinterrad

Aus `15-axle-rear` und `20-wheel-rear`.

![Längere Hinterachse (RearAxelLong)](/assets/dateien/news/fusion-motor-adapter-fuer-den-rc-tractor/rear-axle-long.3mf)

![Angepasstes Hinterrad (Wheel-rear_15)](/assets/dateien/news/fusion-motor-adapter-fuer-den-rc-tractor/wheel-rear-15.3mf)

Wer weiterkonstruieren will: das ganze [Layerling-Projekt](/assets/dateien/news/fusion-motor-adapter-fuer-den-rc-tractor/boots-fusion.lyl) mit allen Teilen – lässt sich in [Layerling](https://layerling.com/) öffnen.

Als Nächstes: drucken, einbauen, ausprobieren, ob alles ineinandergreift.

---

Die Teile sind Abwandlungen des **[RC Tractor](https://www.printables.com/model/1714813-rc-tractor)** von **[ProfessorBoots](https://www.printables.com/@ProfJohnny_823077)** und stehen wie das Original unter der Lizenz [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.de): nennen, nicht kommerziell, unter gleichen Bedingungen weitergeben.
