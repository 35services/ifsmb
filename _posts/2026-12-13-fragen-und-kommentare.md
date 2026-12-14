---
title: "Fragen und Kommentare zu jeder Seite – ohne Anmeldung, ohne Captcha"
date: 2026-12-13 20:30:00 +0100
author: falko-richter
tags: [ifsmb-de]
linked: [/impressum/, /angebot/, /maschinenlesbar/]
uuid: 2a8d65c3-abef-4ad8-90b4-17c54712280a
---

Auf ifsmb.de steht inzwischen eine ganze Menge: AGs, Projekte, Termine, Geräte, Herausforderungen. Und immer wieder fehlt etwas, stimmt nicht mehr oder wirft eine Frage auf – „Gibt es die AG auch bei uns?“, „Der Termin ist doch eine Woche später?“, „Wie habt ihr das gelöst?“. Bisher musste man dafür eine E-Mail-Adresse suchen oder sich bei GitHub auskennen. Das geht jetzt einfacher.

### Unten auf jeder Seite: 💬 Frage oder Kommentar?

Unter jedem Beitrag, Termin, Projekt, Gerät, Teamprofil und jeder Textseite steht jetzt der Knopf **„💬 Frage oder Kommentar?“**. Er öffnet ein kleines Fenster mit zwei Wegen:

- **Per Formular** – ohne Anmeldung. Nachricht schreiben, auf „Absenden“ drücken, fertig. Name und E-Mail-Adresse sind freiwillig; wer eine Adresse angibt, bekommt eine Antwort. Die Nachricht ist **nicht öffentlich**, sie kommt per E-Mail bei uns an.
- **Öffentlich auf GitHub** – für alle mit GitHub-Konto. Ein Klick legt ein „Issue“ an, in dem Adresse und Kennung der Seite schon eingetragen sind. Dort können alle mitlesen und mitdiskutieren.

![Das Fenster „Frage oder Kommentar zu ‚Angebot‘“: oben das Formular mit Name, E-Mail und einer Beispiel-Nachricht („Gibt es die AG auch an unserer Schule?“), darunter der Knopf „Absenden“ und der Abschnitt „Öffentlich auf GitHub“](/assets/images/news/fragen-und-kommentare/01.jpg)
{: .gallery}

Damit wir wissen, worum es geht, schickt das Formular die Seite gleich mit: ihre Adresse, ihren Titel und ihre [maschinenlesbare Beschreibung]({{ '/maschinenlesbar/' | relative_url }}). Niemand muss mehr erklären, welchen Termin oder welches Projekt er meint.

### Kein Captcha, kein fremder Dienst

Kontaktformulare ziehen Spam an wie Licht die Motten. Die übliche Abwehr sind Captchas – Ampeln und Zebrastreifen anklicken –, meistens von Google, und dafür lädt die Seite Skripte von fremden Servern. Das passt nicht zu dieser Website, die verspricht, genau das nicht zu tun ([Datenschutz]({{ '/impressum/#kommentare' | relative_url }})).

Deshalb läuft das Formular über ein **kleines Programm auf unserem eigenen Webspace**, und der Schutz gegen Spam steckt in einer Aufgabe, die **dein Browser** löst, während du tippst: Er rechnet für ein paar Zehntelsekunden ein Rätsel aus, von dem du nichts merkst. Für eine Nachricht ist das nichts – wer aber tausende Werbe-Nachrichten verschicken will, müsste für jede einzelne rechnen. Dazu kommen ein paar einfache Regeln: nicht schneller als ein Mensch, nicht mehr als fünf Nachrichten pro Stunde von derselben Verbindung, nicht mehr als drei Links.

Erste Idee war übrigens ein fertiger Dienst (formsubmit.co) – der war beim Ausprobieren aber gerade überlastet. Im Nachhinein ein Glück: So bleibt alles bei uns.

### Für Technikinteressierte {#technik}

Wer wissen will, wie das genau funktioniert – hier die Kurzfassung. Die ausführliche Beschreibung mit Ablaufbild, allen Regeln, Tests und Fehlersuche steht in **[COMMENTS.md auf GitHub](https://github.com/falkorichter/ifsmb.de/blob/main/COMMENTS.md)**.

- **Die Website bleibt statisch.** ifsmb.de ist eine [Jekyll](https://jekyllrb.com/)-Seite auf GitHub Pages – ohne Server, der etwas annehmen könnte. Das Formular schickt deshalb per `fetch` an ein PHP-Skript auf einem eigenen Webspace ([`_server/comment/comment.php`](https://github.com/falkorichter/ifsmb.de/blob/main/_server/comment/comment.php), etwa 200 Zeilen, keine Datenbank, keine Bibliotheken), das die Nachricht per E-Mail weiterleitet (über `mail()` oder selbst per SMTP). Die Empfänger-Adresse steht nur in der Konfiguration auf dem Server, nicht auf der Website.
- **Proof of Work statt Captcha.** Beim Öffnen des Fensters holt der Browser eine Aufgabe ab: Zeitpunkt, Zufallszahl und Schwierigkeit, vom Server mit einem Geheimnis signiert (HMAC-SHA256). Der Browser sucht dann mit der Web-Crypto-Schnittstelle eine Zahl *n*, sodass `SHA-256("<aufgabe>:<n>")` mit 16 Null-Bits beginnt – im Schnitt 65 536 Versuche, auf einem Handy unter einer Sekunde. Der Server prüft das mit einer einzigen Rechnung.
- **Weitere Regeln auf dem Server:** Die Aufgabe gilt frühestens nach 3 Sekunden und höchstens 2 Stunden und nur einmal; nur Seiten von ifsmb.de dürfen schicken (`Origin`-Kopf und CORS); ein unsichtbares Feld lockt einfache Bots in die Falle; höchstens 3 Links; höchstens 5 Nachrichten pro Stunde und IP-Adresse – gespeichert wird davon nur ein Hash, der nach einer Stunde gelöscht wird; Kopfzeilen der E-Mail werden gegen eingeschleuste `Bcc:` abgesichert.
- **Die Seite beschreibt sich selbst.** Jede Seite trägt [Microdata nach schema.org]({{ '/maschinenlesbar/' | relative_url }}) – Art, Name, Adresse, Kennung. Das Formular liest sie aus und schickt sie als JSON mit; in der Mail steht also genau, um welche Seite es geht, auch wenn sie später umzieht (die Kennung bleibt).
- **Getestet:** Ein PHP-Test startet das Skript mit Test-Einstellungen und probiert 35 Fälle durch – von „zu schnell“ über manipulierte Signaturen und Header-Injection bis zur sechsten Nachricht in der Stunde und einem Mailprogramm, das streikt ([`test_endpoint.php`](https://github.com/falkorichter/ifsmb.de/blob/main/_server/comment/test_endpoint.php)). Ein Browser-Test klickt das Fenster in einem echten Chrome durch und liest die Mail, die dabei herauskommt ([`comment.test.js`](https://github.com/falkorichter/ifsmb.de/blob/main/_tests/e2e/comment.test.js)). Beide laufen bei jeder Änderung automatisch.
- **Ohne JavaScript** führt der Knopf direkt zum GitHub-Issue; das Formular erscheint nur, wenn der Browser die Aufgabe auch lösen kann.

Der ganze Code ist offen. Wer das für die eigene Website übernehmen will: [COMMENTS.md](https://github.com/falkorichter/ifsmb.de/blob/main/COMMENTS.md) und die [Anleitung zum Einrichten](https://github.com/falkorichter/ifsmb.de/blob/main/_server/comment/README.md) erklären alles. Und wenn etwas nicht klappt – ihr wisst ja jetzt, wo der Knopf ist. 💬
