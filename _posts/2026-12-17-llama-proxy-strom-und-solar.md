---
title: "KI-Server: Der Proxy rechnet jetzt mit der Sonne"
date: 2026-12-17 10:30:00 +0100
author: falko-richter
personal: true
tags: [ki-server]
projects: [ki-server-anton]
team: [anton]
linked: [/news/2026/11/16/ki-server-wecker-wird-schlauer/, /news/2026/11/25/ki-server-auf-wunsch-an-und-aus/, /team/anton/]
links:
  - title: "llama-proxy auf GitHub"
    url: https://github.com/baimwz/llama-proxy
    category: link
social_media_preview_image: /assets/images/news/llama-proxy-strom-und-solar/01-social.jpg
uuid: 34dbd749-a810-4ae4-baa4-c9c02ae7bd3c
---
Seit dem [letzten Update]({{ '/news/2026/11/25/ki-server-auf-wunsch-an-und-aus/' | relative_url }}) läuft der KI-Server im Keller im Alltag – und der Proxy davor, der ihn [weckt und wieder schlafen legt]({{ '/news/2026/11/16/ki-server-wecker-wird-schlauer/' | relative_url }}), ist ordentlich gewachsen: [Anton]({{ '/team/anton/' | relative_url }}) hat weitergebaut. Zwischen dem 27. November und dem 3. Dezember sind zwölf weitere Commits ins öffentliche Repo [llama-proxy](https://github.com/baimwz/llama-proxy) gekommen. Die größte Neuerung: Der Proxy weiß jetzt, wie viel Strom die Anfragen kosten – und ob die Sonne ihn bezahlt.

**Was neu ist**

- **Strom und Solar** ([Phase 4](https://github.com/baimwz/llama-proxy/commit/edf3aa5)): Ein kleines eigenes Solarmodell rechnet aus der kostenlosen Wettervorhersage von [Open-Meteo](https://open-meteo.com) die PV-Erzeugung der nächsten drei Tage aus, dazu kommt der Ladestand der Hausbatterie. Was voraussichtlich übrig bleibt, wird zu einem Tageskontingent (immer von 5 Uhr bis 5 Uhr). Wer innerhalb des Kontingents rechnet, zahlt den günstigen Solarpreis, danach den Netzpreis. Verteilt wird „kleine Nutzer zuerst“. Seit einem [weiteren Commit](https://github.com/baimwz/llama-proxy/commit/e65b4a2) versteht das Modell auch Anlagen mit mehreren Dachflächen (Ost/West/Süd).
- **Buchhaltung und 30-Tage-Chart** ([Phase 4.1](https://github.com/baimwz/llama-proxy/commit/37881e6)): Jede*r sieht die eigenen Stromkosten im Monat und ein Balkendiagramm „Solar vs. Netz“ der letzten 30 Tage; auf der Admin-Seite gibt es Kosten, Zahlungen und den offenen Stand pro Person.
- **Wartungsmodus** ([Commit](https://github.com/baimwz/llama-proxy/commit/b7df3d1)): ein vierter Knopf für den Admin – der Server bleibt dann dauerhaft an, Leerlauf-Abschaltung und „Server abschalten“ sind gesperrt. Praktisch, wenn man am Server selbst schraubt.
- **Fairer Scheduler** ([Commit](https://github.com/baimwz/llama-proxy/commit/2c8b9ef)): Große Jobs laufen jetzt wirklich allein auf der GPU, auch kleine starten nicht mehr daneben, und ein wartender großer Job verhungert nicht mehr hinter vielen kleinen.
- **Server-Log im Browser** ([Commit](https://github.com/baimwz/llama-proxy/commit/f81100b)): Die Admin-Seite holt das Konsolen-Log von llama.cpp per SSH vom Server, auch die Zeilen vom Hochfahren.
- **Kleinigkeiten in der Oberfläche** ([Commit](https://github.com/baimwz/llama-proxy/commit/a9d8de5)): Der Status steht jetzt auf Deutsch da („läuft“ in Grün, „idle“ in Gelb, „weckt auf …“, „schaltet ab …“, „aus“), und der Auslastungsgraph hat eine beschriftete Achse.

**Ein Blick auf meine Nutzung**

So sieht die Oberfläche heute Morgen aus, wenn ich mich anmelde. Der Server ist gerade im Leerlauf („idle“), das Modell ist weiterhin Qwen3-27B, und das letzte Hochfahren nach dem Wecken hat **70 Sekunden** gedauert. In den letzten zwölf Stunden war die GPU – über alle Nutzer zusammen – 1,5 Stunden beschäftigt, mit 108 Jobs.

Meine eigene Bilanz der letzten 30 Tage: rund **5,6 Millionen** neue Prompt-Tokens, **1,2 Millionen** Tokens als Antwort und gut **20 Millionen** Prompt-Tokens, die der Server direkt aus seinem Cache bedienen konnte – beim agentischen Programmieren wird derselbe Kontext eben immer wieder geschickt. Das waren 586 Anfragen, 13,7 Stunden Rechenzeit und 9,3 Stunden, in denen der Server für mich an war, ohne zu rechnen. Zusammen ergibt das etwa **4,9 kWh**. Das ist allerdings noch kein Messwert, sondern eine Schätzung aus den eingestellten Durchschnittsverbräuchen für Leerlauf, Prompt-Verarbeitung und Antworten – echte Messwerte sollen später kommen.

Im Dezember zeigt die Seite übrigens „keine Quota – alles Netzpreis“: Im Winter reicht die Sonne eben nicht, wie schon im letzten Beitrag vermutet. Meine Stromkosten für den Monat liegen bisher bei 7 Cent.

![Web-Oberfläche des llama-proxy: Karte „Heute“ ohne Serverzeit, Live-Status mit Server im Leerlauf, Modell qwen3-27b, letzte Boot-Zeit 70 Sekunden und den Knöpfen „Server wecken“, „Server abschalten“ und „Abschaltung zurücksetzen“, darunter der Auslastungsgraph der letzten zwölf Stunden und der Anfang der Karte „Strom & PV“ mit dem Hinweis „keine Quota – alles Netzpreis“](/assets/images/news/llama-proxy-strom-und-solar/01.jpg)
![Weiter unten auf derselben Seite: Balkendiagramm „Verbrauch – letzte 30 Tage“ mit Solar und Netz, nur zwei kleine Netz-Balken Anfang Dezember, und die Tabelle „Meine Nutzung“ mit Prompt-, Completion- und Cache-Tokens, Anfragen, Rechenzeit, Leerlauf und geschätztem Strom pro Tag](/assets/images/news/llama-proxy-strom-und-solar/02.jpg)
{: .gallery}

Wer selbst so einen schlafenden KI-Server bauen will: Die Einrichtung steht ausführlich im [README des Repos](https://github.com/baimwz/llama-proxy#readme), die Solar-Abrechnung ist dort ausdrücklich optional und standardmäßig aus.
