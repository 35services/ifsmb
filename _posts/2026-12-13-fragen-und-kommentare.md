---
title: "Fragen und Kommentare zu jeder Seite – ohne Anmeldung, ohne Captcha"
date: 2026-12-13 20:30:00 +0100
author: falko-richter
tags: [ifsmb-de]
linked: [/impressum/, /angebot/, /maschinenlesbar/, /projects/mini-250gr-nurflugler/]
uuid: 2a8d65c3-abef-4ad8-90b4-17c54712280a
---

Auf ifsmb.de steht inzwischen eine ganze Menge: AGs, Projekte, Termine, Geräte, Herausforderungen. Und immer wieder fehlt etwas, stimmt nicht mehr oder wirft eine Frage auf – „Gibt es die AG auch bei uns?“, „Der Termin ist doch eine Woche später?“, „Wie habt ihr das gelöst?“. Bisher musste man dafür eine E-Mail-Adresse suchen oder sich bei GitHub auskennen. Das geht jetzt einfacher.

### Unten auf jeder Seite: 💬 Frage oder Kommentar?

Unter jedem Beitrag, Termin, Projekt, Gerät, Teamprofil und jeder Textseite steht jetzt der Knopf **„💬 Frage oder Kommentar?“**. Er öffnet ein kleines Fenster mit zwei Wegen:

- **Per Formular** – ohne Anmeldung. Nachricht schreiben, auf „Absenden“ drücken, fertig. Name und E-Mail-Adresse sind freiwillig; wer eine Adresse angibt, bekommt eine Antwort. Die Nachricht kommt per E-Mail bei uns an und ist **nicht öffentlich** – außer du erlaubst es mit einem Haken (siehe unten).
- **Öffentlich auf GitHub** – für alle mit GitHub-Konto. Ein Klick legt ein „Issue“ an, in dem Adresse und Kennung der Seite schon eingetragen sind. Dort können alle mitlesen und mitdiskutieren.

![Das Fenster „Frage oder Kommentar zu ‚Angebot‘“: oben das Formular mit Name, E-Mail und einer Beispiel-Nachricht („Gibt es die AG auch an unserer Schule?“), darunter der Knopf „Absenden“ und der Abschnitt „Öffentlich auf GitHub“](/assets/images/news/fragen-und-kommentare/01.jpg)
{: .gallery}

Damit wir wissen, worum es geht, schickt das Formular die Seite gleich mit: ihre Adresse, ihren Titel und ihre [maschinenlesbare Beschreibung]({{ '/maschinenlesbar/' | relative_url }}). Niemand muss mehr erklären, welchen Termin oder welches Projekt er meint.

### Kommentare öffentlich – nur mit Erlaubnis {#oeffentlich}

*Ergänzt am 15.12.2026:* Manche Fragen und Hinweise sind auch für andere interessant. Deshalb gibt es im Formular jetzt einen Haken **„Darf nach unserer Freigabe mit Name und Datum öffentlich bei dieser Seite erscheinen (die E-Mail-Adresse nie)“**. Ohne Haken bleibt alles wie bisher: Die Nachricht landet nur bei uns.

Mit Haken passiert Folgendes:

1. Der Kommentar wird gespeichert und wartet. In der Mail an uns stehen zwei Links: **Freigeben** und **Löschen**.
2. Erst wenn wir freigeben, wird er öffentlich – ohne E-Mail-Adresse, nur mit Name (oder „Ohne Namen“), Datum und Text.
3. Oben auf der Seite, neben „Persönlich“ und „Aktuell“, steht dann **„💬 1 Kommentar“**. Ein Klick öffnet das Fenster, in dem alle freigegebenen Kommentare über dem Formular stehen.

Der erste öffentliche Kommentar kam von Anton zum [Mini-Nurflügler]({{ '/projects/mini-250gr-nurflugler/' | relative_url }}) – noch bevor es den Haken gab; er hat nachträglich zugestimmt:

![Das Fenster „Frage oder Kommentar zu ‚Mini (<250gr) Nurflügler‘“: oben „Kommentare (1)“ mit dem Kommentar von Anton vom 14.12.2026 („unbedingt mit autopilot, das dürfte doch deutlich stabiler fliegen. Oder? Ich will auch übrigens …“), darunter der Anfang des Formulars](/assets/images/news/fragen-und-kommentare/02.jpg)
{: .gallery}

Zahl und Liste holt dein Browser beim Aufruf der Seite von unserem eigenen Webspace – nur mit der Kennung der Seite, ohne fremden Dienst. So erscheint ein freigegebener Kommentar sofort, ohne dass die Website neu gebaut werden muss ([Datenschutz]({{ '/impressum/#kommentare' | relative_url }})). *Geändert am 15.12.2026:* Anfangs standen Zahl und Liste fest in der Seite und wurden beim Bauen der Website abgeholt, mehrmals am Tag.

### Kein Captcha, kein fremder Dienst

Kontaktformulare ziehen Spam an wie Licht die Motten. Die übliche Abwehr sind Captchas – Ampeln und Zebrastreifen anklicken –, meistens von Google, und dafür lädt die Seite Skripte von fremden Servern. Das passt nicht zu dieser Website, die verspricht, genau das nicht zu tun ([Datenschutz]({{ '/impressum/#kommentare' | relative_url }})).

Deshalb läuft das Formular über ein **kleines Programm auf unserem eigenen Webspace**, und der Schutz gegen Spam steckt in einer Aufgabe, die **dein Browser** löst, während du tippst: Er rechnet für ein paar Zehntelsekunden ein Rätsel aus, von dem du nichts merkst. Für eine Nachricht ist das nichts – wer aber tausende Werbe-Nachrichten verschicken will, müsste für jede einzelne rechnen. Dazu kommen ein paar einfache Regeln: nicht schneller als ein Mensch, nicht mehr als fünf Nachrichten pro Stunde von derselben Verbindung, nicht mehr als drei Links.

Erste Idee war übrigens ein fertiger Dienst (formsubmit.co) – der war beim Ausprobieren aber gerade überlastet. Im Nachhinein ein Glück: So bleibt alles bei uns.

### Für Technikinteressierte {#technik}

Wer wissen will, wie das genau funktioniert – hier die Kurzfassung. Die ausführliche Beschreibung mit Ablaufbild, allen Regeln, Tests und Fehlersuche steht in **[COMMENTS.md auf GitHub](https://github.com/falkorichter/ifsmb.de/blob/main/COMMENTS.md)**.

- **Die Website bleibt statisch.** ifsmb.de ist eine [Jekyll](https://jekyllrb.com/)-Seite auf GitHub Pages – ohne Server, der etwas annehmen könnte. Das Formular schickt deshalb per `fetch` an ein PHP-Skript auf einem eigenen Webspace ([`_server/comment/comment.php`](https://github.com/falkorichter/ifsmb.de/blob/main/_server/comment/comment.php), etwa 450 Zeilen, keine Datenbank, keine Bibliotheken), das die Nachricht per E-Mail weiterleitet (über `mail()` oder selbst per SMTP). Die Empfänger-Adresse steht nur in der Konfiguration auf dem Server, nicht auf der Website.
- **Proof of Work statt Captcha.** Beim Öffnen des Fensters holt der Browser eine Aufgabe ab: Zeitpunkt, Zufallszahl und Schwierigkeit, vom Server mit einem Geheimnis signiert (HMAC-SHA256). Der Browser sucht dann mit der Web-Crypto-Schnittstelle eine Zahl *n*, sodass `SHA-256("<aufgabe>:<n>")` mit 16 Null-Bits beginnt – im Schnitt 65 536 Versuche, auf einem Handy unter einer Sekunde. Der Server prüft das mit einer einzigen Rechnung.
- **Weitere Regeln auf dem Server:** Die Aufgabe gilt frühestens nach 3 Sekunden und höchstens 2 Stunden und nur einmal; nur Seiten von ifsmb.de dürfen schicken (`Origin`-Kopf und CORS); ein unsichtbares Feld lockt einfache Bots in die Falle; höchstens 3 Links; höchstens 5 Nachrichten pro Stunde und IP-Adresse – gespeichert wird davon nur ein Hash, der nach einer Stunde gelöscht wird; Kopfzeilen der E-Mail werden gegen eingeschleuste `Bcc:` abgesichert.
- **Öffentliche Kommentare ohne Datenbank.** Jeder Kommentar mit Haken ist eine kleine JSON-Datei `data/comments/<uuid der Seite>/<uuid des Kommentars>.json` auf dem Webspace (Status „wartet“ oder „freigegeben“, nie mit E-Mail-Adresse; nicht von außen lesbar). Die Links in der Mail sind mit demselben Geheimnis signiert – sie gelten nur für genau diesen Kommentar. Ein Klick zeigt erst eine Seite mit Knopf, freigegeben wird nur per Knopfdruck; so können Virenscanner, die Links in Mails vorab öffnen, nichts freischalten. Nicht freigegebene Kommentare löscht das Skript nach 60 Tagen. Zahl und Liste lädt [`comment.js`](https://github.com/falkorichter/ifsmb.de/blob/main/assets/js/comment.js) beim Aufruf der Seite. Damit Website und Webspace zusammenpassen, nennt das Skript auf Nachfrage die Prüfsumme jeder seiner Dateien; die Website kennt die erwartete und meldet Abweichungen ([`check_comment_backend.rb`](https://github.com/falkorichter/ifsmb.de/blob/main/_scripts/check_comment_backend.rb)).
- **Die Seite beschreibt sich selbst.** Jede Seite trägt [Microdata nach schema.org]({{ '/maschinenlesbar/' | relative_url }}) – Art, Name, Adresse, Kennung. Das Formular liest sie aus und schickt sie als JSON mit; in der Mail steht also genau, um welche Seite es geht, auch wenn sie später umzieht (die Kennung bleibt).
- **Getestet:** Ein PHP-Test startet das Skript mit Test-Einstellungen und probiert 66 Fälle durch – von „zu schnell“ über manipulierte Signaturen und Header-Injection bis zur sechsten Nachricht in der Stunde, einem Mailprogramm, das streikt, und gefälschten Freigabe-Links ([`test_endpoint.php`](https://github.com/falkorichter/ifsmb.de/blob/main/_server/comment/test_endpoint.php)). Ein Browser-Test klickt das Fenster in einem echten Chrome durch, liest die Mail, die dabei herauskommt, gibt den Kommentar über den Link frei und prüft, dass er im Fenster erscheint ([`comment.test.js`](https://github.com/falkorichter/ifsmb.de/blob/main/_tests/e2e/comment.test.js)). Beide laufen bei jeder Änderung automatisch.
- **Ohne JavaScript** führt der Knopf direkt zum GitHub-Issue; das Formular erscheint nur, wenn der Browser die Aufgabe auch lösen kann.

Der ganze Code ist offen. Wer das für die eigene Website übernehmen will: [COMMENTS.md](https://github.com/falkorichter/ifsmb.de/blob/main/COMMENTS.md) und die [Anleitung zum Einrichten](https://github.com/falkorichter/ifsmb.de/blob/main/_server/comment/README.md) erklären alles. Und wenn etwas nicht klappt – ihr wisst ja jetzt, wo der Knopf ist. 💬
