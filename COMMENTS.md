# Fragen und Kommentare – „💬 Frage oder Kommentar?“

Unter jeder Inhaltsseite (Beitrag, Termin, Projekt, Gerät, Herausforderung, Teamprofil, Presse, Partner- und Textseite) steht der Knopf **„💬 Frage oder Kommentar?“**. Er öffnet ein Fenster mit zwei Wegen, uns etwas zu sagen:

1. **Formular** – ohne Anmeldung, nicht öffentlich. Die Nachricht geht an ein kleines PHP-Skript auf unserem eigenen Webspace und von dort per E-Mail an uns. Kein fremder Dienst, kein Captcha.
2. **GitHub-Issue** – öffentlich, mit GitHub-Konto; Adresse, Art und Kennung (uuid) der Seite sind schon eingetragen.

Dieses Dokument erklärt, wie das funktioniert, wie man es testet und was man bei Fehlern tut. Einrichten auf dem Webspace: [`_server/comment/README.md`](_server/comment/README.md). Für Besucher*innen erklärt im Beitrag [„Fragen und Kommentare zu jeder Seite“](https://ifsmb.de/news/2026/12/13/fragen-und-kommentare/), Datenschutz im [Impressum](https://ifsmb.de/impressum/#kommentare).

## Überblick

```
 Browser (ifsmb.de, statisch)                       Webspace (deadfalkon.de/formsubmit/, PHP 8)
 ────────────────────────────                       ─────────────────────────────────────────────
 Klick auf 💬 / Tippen im Formular
   │  GET ?action=challenge   (Origin: https://ifsmb.de) ──►  prüft Origin, signiert {Zeit, Zufall, Schwierigkeit}
   │  ◄── {"challenge": "<daten>.<hmac>", "difficulty": 16}      mit dem Geheimnis (HMAC-SHA256)
   │
 rechnet im Hintergrund: Zahl n, sodass
 SHA-256("<challenge>:<n>") mit 16 Null-Bits beginnt  (≈ 65 000 Versuche, unter 1 s)
   │
 „Absenden“
   │  POST Formularfelder + Microdata-JSON + challenge + n ──►  prüft: Origin · Signatur · Alter (3 s … 2 h) ·
   │                                                            einmalig · Rechenaufgabe · Honigtopf leer ·
   │                                                            Seite gehört zu ifsmb.de · ≤ 3 Links ·
   │                                                            ≤ 5 Nachrichten/Stunde pro IP
   │  ◄── {"ok": true}  oder  {"ok": false, "error": "…"}      → mail() an die Adresse aus config.php
 Danke-Hinweis / Fehlerhinweis
```

Ohne JavaScript (oder ohne `fetch`/`crypto.subtle`) bleibt das Formular ausgeblendet; der Knopf führt dann direkt zum GitHub-Issue.

## Dateien

| Datei | Was |
|---|---|
| `_includes/comment-button.html` | Knopf und Fenster (Formular nur mit `comments.endpoint`, GitHub nur mit `repository`); versteckte Felder: Adresse, Titel, Art (schema.org), uuid |
| `assets/js/comment.js` | holt die Aufgabe, löst sie (Web Crypto, in Paketen zu 512, die Seite bleibt bedienbar), schickt das Formular mit den Microdata der Seite (`_includes/microdata.html`) als JSON, zeigt Danke oder Fehler |
| `assets/js/abo.js` | öffnet das Fenster (gemeinsam mit Kalender- und RSS-Fenster); `<seite>#comment` öffnet es direkt |
| `_server/comment/comment.php` | der Endpunkt – auf dem Webspace als `index.php` |
| `_server/comment/config.example.php` | Vorlage für `config.php` (Empfänger, Absender, erlaubte Herkunft, Geheimnis, Grenzen) – `config.php` nie einchecken |
| `_server/comment/test_endpoint.php` | Tests des Endpunkts (siehe unten) |
| `_server/comment/api.yml` | **Beschreibung der HTTP-API** (Aktionen, Parameter, Antworten als JSON Schema, Fehlercodes) mit `api_version` – Vertrag zwischen Website und Webspace |
| `_server/comment/CHANGELOG.md` | **eigener Changelog des Servers**: jede API-Version mit „was beim Hochladen zu tun ist“ |
| `_scripts/check_comment_api.rb` | prüft `api.yml` gegen `comment.php` und den Changelog, die Rückwärtskompatibilität gegenüber `main` und die Antworten des laufenden Skripts (Workflow „Prüfen“) |
| `_tests/e2e/comment.test.js` | Browser-Test des Fensters gegen einen echten lokalen Endpunkt |
| `_config.yml` → `comments.endpoint` | Adresse des Endpunkts; leer = nur GitHub |
| `_includes/comment-count.html` | „💬 3 Kommentare“ oben auf der Seite – versteckt im HTML, `comment.js` füllt die Zahl und zeigt es ab einem Kommentar; öffnet das Fenster |
| `_plugins/comment_version.rb` | Hash von `_server/comment/comment.php` → `site.comments.version` → `data-version` am Formular (erwartete Version des Endpunkts) |
| `_scripts/check_comment_backend.rb` | vergleicht jede Datei auf dem Webspace und im Upload-Ordner mit dem Repository, zeigt Probleme in `config.php`; `--sync <ordner>` bringt den Upload-Ordner auf den Stand (siehe „Version prüfen und hochladen“); `--upload-plan <ordner>` sagt dem Workflow, welche Dateien hochzuladen sind |
| `.github/workflows/comment-deploy.yml` | **lädt den Endpunkt automatisch hoch** (FTP mit TLS) nach jedem Push auf `main`, der `comment.php` oder `mailtest.php` ändert, und prüft danach den Webspace; von Hand als Probelauf (siehe „Version prüfen und hochladen“) |
| `_scripts/deploy_comment_endpoint.sh` | das Hochladen selbst (`lftp`): nur geänderte Dateien, je über eine temporäre Datei in `data/` und Umbenennen; nie `config.php` oder Kommentare; `--dry-run` ändert nichts |
| `.github/workflows/pages.yml` | ruft beim Deployment `check_comment_backend.rb --nur-warnen` auf: Warnung, wenn der Webspace nicht auf dem Stand ist |
| `_data/i18n/*.yml` → `comment.*` | Texte auf Deutsch, Englisch, Französisch |
| `impressum/index.md` (`#kommentare`) | Datenschutz |

Der Knopf steht direkt unter dem Inhalt, über den „Verbindungen“, und ist so breit wie der Text: `_includes/verbindungen.html` bindet ihn ein (`inline=true`); auf Seiten ohne „Verbindungen“ (einfache Textseiten) setzt ihn `_layouts/default.html` unter den Inhalt – nie doppelt. Seiten ohne `uuid` (Übersichten), Weiterleitungen und verschlüsselte Seiten bekommen keinen Knopf; `comments: false` im Front Matter blendet ihn auf einer Seite aus.

## Öffentliche Kommentare

Wer im Formular **„Darf nach unserer Freigabe … öffentlich erscheinen“** ankreuzt, erlaubt die Veröffentlichung. Nur dann speichert der Endpunkt die Nachricht – ohne Haken geht sie nur per Mail an uns, wie bisher.

```
 Formular mit Haken ──► data/comments/<seiten-uuid>/<kommentar-uuid>.json   status: "pending"
                         {id, page_uuid, page, title, name, message, date}   (nie die E-Mail-Adresse)
                    ──► Mail mit „Darf veröffentlicht werden: ja“ und zwei Links:
                          Freigeben: …?action=moderate&page=…&id=…&do=approve&sig=<HMAC>
                          Löschen:   …?action=moderate&page=…&id=…&do=delete&sig=<HMAC>
 Link öffnen (GET)  ──► Seite mit dem Kommentar und einem Knopf – ändert noch nichts
 Knopf (POST)       ──► status: "approved"  bzw. Datei gelöscht
```

- **Warum ein Knopf statt eines direkten Links?** Mailprogramme und Virenscanner rufen Links in Mails oft selbst auf. Mit GET allein würde jeder Kommentar sofort freigegeben.
- **Die Links sind signiert** (HMAC mit `secret`) und gelten für genau diesen Kommentar und genau diese Aktion; ohne Mail kann niemand freigeben. Der Löschen-Link funktioniert auch nach der Freigabe noch: Damit verschwindet ein veröffentlichter Kommentar wieder.
- **Mehrere Empfänger*innen:** `to` in `config.php` darf eine Adresse sein, mehrere mit Komma (`'a@…, b@…'`) oder eine Liste (`['a@…', 'b@…']`). Alle bekommen dieselbe Mail mit denselben Links und sehen die anderen unter „An:“; wer zuerst klickt, gibt frei oder löscht. Bei SMTP geht ein `RCPT TO` je Adresse raus – lehnt der Server eine ab, bekommen die anderen die Mail trotzdem (`data/error.log`: „1 of 2 recipients rejected“, ohne Adressen). `mailtest.php` zeigt die Zahl der gültigen Empfänger*innen.
- **Nicht freigegebene** werden nach `pending_days` (60) Tagen gelöscht. Geht die Mail nicht raus, wird der Kommentar gar nicht erst behalten (sonst hätte niemand die Links).
- **Anzeigen (nur JavaScript, kein Neubau):** Beim Aufruf einer Seite fragt `comment.js` den Endpunkt (`?action=comments&uuid=…`, öffentliche Felder `id`, `name`, `message`, `date` plus `version`) und füllt die Zahl oben (`_includes/comment-count.html`) und die Liste oben im Fenster (`_includes/comment-button.html`). Freigaben erscheinen damit sofort, ohne die Website neu zu bauen. Klappt die Anfrage nicht, bleibt beides versteckt; beim Öffnen des Fensters wird es noch einmal versucht. Ohne JavaScript gibt es weder Zahl noch Liste (der Knopf führt dann zu GitHub). Datenschutz: Jede Seite mit Kommentar-Knopf stellt damit beim Aufruf eine Verbindung zu unserem Webspace her – im Impressum (`#kommentare`) beschrieben. Der Endpunkt spart sich bei dieser Anfrage das Aufräumen von `data/`, damit sie billig bleibt.
- **Sicherheit:** Text erscheint immer nur als Text (im JS `textContent`), Zeilenumbrüche werden zu `<br>`. Die Seiten-uuid wird streng geprüft (kein Pfad über `../`).

## Was liegt in `data/`?

| Ordner/Datei | Inhalt | wie lange |
|---|---|---|
| `used/` | eine **leere** Datei pro benutzter Rechenaufgabe, Name = SHA-256 der Aufgabe – damit jede nur einmal gilt | 2 Stunden (`max_age`) |
| `rate/` | eine Datei pro IP-Adresse, Name = HMAC der IP (nicht zurückrechenbar), Inhalt = Zeitpunkte der Nachrichten der letzten Stunde – für das Rate-Limit | 1 Stunde |
| `comments/<seiten-uuid>/<id>.json` | öffentliche Kommentare (nur mit Haken): wartend oder freigegeben | wartend 60 Tage, freigegeben bis zum Löschen |
| `error.log` | nur bei Fehlern beim Versand: Grund, PHP-Version – ohne Nachrichten und Adressen | bis man sie löscht |
| `mail.log` | nur mit `transport: "log"` (Tests) | – |
| `.htaccess` | `Require all denied` – der Ordner ist von außen nicht lesbar | – |

Nachrichten ohne Haken liegen **nirgends** auf dem Server, nur in der Mail.

## Spamschutz im Einzelnen

| Regel | Warum | Fehlercode |
|---|---|---|
| **Herkunft:** `Origin` muss in `allowed_origins` stehen, und die mitgeschickte Seiten-Adresse muss zu einer davon gehören | Andere Websites und Skripte ohne Browser können das Formular nicht benutzen; Antworten bekommen nur erlaubte Seiten (CORS) | `origin`, `invalid` |
| **Signierte Aufgabe** (HMAC mit `secret`) | Aufgaben kann nur der Server ausstellen; verändern fällt auf | `invalid` |
| **Rechenaufgabe** (Proof of Work, `difficulty` Null-Bits) | Für einen Menschen unter einer Sekunde, beim Tippen schon erledigt; für tausende Nachrichten teuer | `invalid` |
| **Zeitfenster:** frühestens `min_seconds` (3 s), spätestens `max_age` (2 h) | Bots schicken sofort; alte Aufgaben lassen sich nicht sammeln | `too_fast`, `expired` |
| **Einmalig:** jede Aufgabe nur einmal (Hash in `data/used/`, 2 h) | Keine Wiederholung derselben Anfrage | `expired` |
| **Honigtopf:** unsichtbares Feld `website` muss leer bleiben | Einfache Bots füllen alles aus – sie bekommen „ok“, aber es geht keine Mail raus | (scheinbar ok) |
| **Links:** höchstens `max_links` (3) | Typischer Werbe-Spam | `spam` |
| **Rate-Limit:** höchstens `rate_limit` (5) pro Stunde und IP; gespeichert nur HMAC(IP) in `data/rate/`, nach 1 h gelöscht | Bremst Massenversand von einer Adresse | `rate_limited` (HTTP 429) |
| **Eingaben:** Längen begrenzt, E-Mail-Adresse geprüft, Kopfzeilen ohne Zeilenumbruch | Keine Header-Injection (z. B. versteckte `Bcc:`) | `email`, `invalid` |

`comment.js` behandelt `too_fast` (wartet und schickt dieselbe Aufgabe noch einmal) und `expired`/`invalid` (holt eine neue Aufgabe) selbst; bei `rate_limited` und allen anderen Fehlern erscheint ein Hinweis mit dem Verweis auf GitHub, der Text bleibt im Formular stehen.

## Testen

### 1. Endpunkt (PHP) – automatisch

```bash
php _server/comment/test_endpoint.php
```

Kopiert `comment.php` mit einer Test-Konfiguration in einen temporären Ordner, startet dort PHPs eingebauten Server und prüft: Herkunft (fehlend, fremd, erlaubt + CORS-Kopf), zu schnell, falsche Lösung, veränderte Signatur, gültig (inkl. Inhalt der Mail: Betreff, Reply-To, Seite, uuid, Microdata), Header-Injection, Wiederholung, Links, fremde Seiten-Adresse, zu kurze Nachricht, Honigtopf, Rate-Limit (5. ok, 6. → 429, genau 5 Mails) und die `.htaccess` in `data/`. Danach der echte Weg über `mail()` mit nachgebauten sendmail-Programmen (PHP neu gestartet mit `-d sendmail_path=…`, wie es der Webhoster festlegt): Absender-Umschlag `-f`, Hoster, der `-f` ablehnt (zweiter Versuch ohne), sendmail kaputt (→ `mail`, Eintrag in `data/error.log` ohne Nachricht und Adressen, Aufgabe nicht verbraucht) ; dann `transport: "smtp"` gegen einen nachgebauten SMTP-Server in einem zweiten Prozess (Anmeldung, Umschlag, Kopfzeilen, Umlaute, Punkt am Zeilenanfang, CRLF, falsches Passwort, Server nicht erreichbar) ; zum Schluss `mailtest.php` (ohne/mit falschem/mit richtigem Schlüssel, Adressen maskiert) – 40 Fälle. Sonst landen Mails nur in einer Log-Datei. Damit nicht vor jedem Absenden auf `min_seconds` gewartet werden muss, datiert der Test die Aufgaben um 2 Sekunden zurück und signiert sie mit dem Test-Schlüssel neu (`solved()`); nur der Fall „zu schnell“ nutzt eine echte. Dauert etwa 8 Sekunden, Exit-Code 1 bei Fehlern. Läuft im Workflow **„Prüfen“** bei jedem Pull Request.

Andere PHP-Version ausprobieren (z. B. die des Webspace) – mit Docker, ohne sie zu installieren:

```bash
docker run --rm -v "$PWD":/app -w /app php:8.3-cli php _server/comment/test_endpoint.php
```

### 2. Fenster im Browser (E2E) – automatisch

```bash
bundle exec jekyll build
node --test _tests/e2e/comment.test.js        # oder alle: _scripts/test_e2e.sh --no-build
```

Startet die gebaute Seite, einen echten lokalen Endpunkt und Chrome (headless) und prüft: Fenster öffnen → ausfüllen → absenden → Danke-Hinweis, Formular verschwindet, Mail enthält Adresse, uuid, Nachricht mit Umlauten und die Microdata der Seite; Endpunkt nicht erreichbar → Fehlerhinweis, Text bleibt; GitHub-Link mit uuid; Übersichtsseiten ohne Fenster. Ohne `php` werden die Tests übersprungen. Läuft im Workflow **„E2E-Tests“** (auch bei Änderungen unter `_server/`).

### 3. Von Hand, lokal

```bash
cp _server/comment/config.example.php _server/comment/config.php
#   → transport: "log", allowed_origins: ["http://127.0.0.1:4005", "https://ifsmb.de"], secret setzen
php -S 127.0.0.1:4011 -t _server/comment
printf 'comments:\n  endpoint: "http://127.0.0.1:4011/comment.php"\n' > /tmp/kommentar.yml
bundle exec jekyll serve --port 4005 --config _config.yml,/tmp/kommentar.yml
```

Dann <http://127.0.0.1:4005/angebot/#comment> öffnen und absenden; die Mail steht in `_server/comment/data/mail.log`. (`https://ifsmb.de` gehört in `allowed_origins`, weil die gebaute Seite absolute Adressen mit der echten Domain mitschickt.) `config.php` und `data/` stehen in `.gitignore`.

### 4. Live auf dem Webspace

```bash
curl -s 'https://deadfalkon.de/formsubmit/?action=challenge'
#   → {"ok":false,"error":"origin"}                         richtig: ohne Herkunft abgelehnt
curl -s -H 'Origin: https://ifsmb.de' 'https://deadfalkon.de/formsubmit/?action=challenge'
#   → {"challenge":"…","difficulty":16}                      richtig: Aufgabe für ifsmb.de
curl -s -o /dev/null -w '%{http_code}\n' https://deadfalkon.de/formsubmit/data/.htaccess
#   → 403 (oder 404/500)                                      richtig: Ordner nicht lesbar
curl -s https://deadfalkon.de/formsubmit/config.php
#   → (leer)                                                   richtig: wird ausgeführt, nicht angezeigt
```

Zum Schluss auf ifsmb.de selbst einen Kommentar schicken und das Postfach prüfen (Betreff „Kommentar: <Titel>“, Antworten gehen an die angegebene Adresse).

### 5. API und Versionen {#api}

Zwei verschiedene Versionen:

| | was | woher | wofür |
|---|---|---|---|
| **API-Version** (`2.0.0`) | Stand der Schnittstelle, [Semantic Versioning](https://semver.org/lang/de/) | `api.yml` → `api_version`, `COMMENT_API_VERSION` in `comment.php`, Abschnitt in `_server/comment/CHANGELOG.md` | Passt eine Website zu einem Endpunkt? Was ändert sich beim Hochladen? |
| **Prüfsumme** (`1a2b3c4d5e6f`) | genau diese Datei | automatisch aus dem Inhalt | Liegt auf dem Webspace wirklich, was im Repository steht? (Abschnitt 6) |

**Bei jeder Änderung an `comment.php`, die man von außen merkt** (Aktion, Parameter, Antwortfeld, Fehlercode, Einstellung):
1. `api.yml` anpassen und `api_version` erhöhen – MAJOR, wenn eine bestehende Website brechen kann (Aktion oder Antwortfeld entfernt, Typ erweitert, Pflichtfeld neu, Feld kürzer, anderer HTTP-Status), sonst MINOR (Neues) oder PATCH (Fehler behoben).
2. `COMMENT_API_VERSION` in `comment.php` auf dieselbe Version.
3. Abschnitt in `_server/comment/CHANGELOG.md` – mit „**Hochladen:** …“ (was auf den Webspace muss, ob `config.php` sich ändert).
4. `ruby _scripts/check_comment_api.rb` – vergleicht mit `main` und startet das Skript:

```
1. Version 2.0.0                       COMMENT_API_VERSION und CHANGELOG passen
2. Rückwärtskompatibel?                gegenüber origin/main: entfernt/verschärft? → Hauptversion nötig
3. Vertrag: laufendes Skript ↔ api.yml challenge, comments, version, submit (echte Rechenaufgabe), moderate, Fehler –
                                       jede Antwort gegen ihr Schema, undokumentierte Felder sind ein Fehler
```

Der Workflow „Prüfen“ lässt einen Pull Request durchfallen, wenn etwas nicht passt. `--base <ref>` vergleicht mit einem anderen Stand, `--no-contract` geht ohne PHP.

**Rückwärtskompatibel heißt hier:** Eine Website, die für die alte Version gebaut ist, funktioniert mit dem neuen Skript weiter. Bisher gilt: Website-Stand vor #497 + Endpunkt 2.0.0 → funktioniert (nur das Abholen beim Bauen fällt mit Warnung weg); Website ab #497 + Endpunkt 1.1.0 → funktioniert, Zahl und Liste erscheinen, die Konsole warnt wegen der Version.

### 6. Version prüfen und hochladen {#version}

Die Website weiß, welche Version des Endpunkts zu ihr gehört; der Endpunkt sagt, welche Dateien bei ihm liegen. So fallen halb hochgeladene, vergessene oder alte Dateien auf.

- **Version** = die ersten 12 Zeichen von SHA-256 über die Datei (Zeilenenden vereinheitlicht, damit ein FTP-Upload im Textmodus nichts ändert). Dieselbe Formel steht in `comment.php` (`endpoint_version()`, `endpoint_files()`), `_plugins/comment_version.rb` und `_scripts/check_comment_backend.rb`. Nichts muss von Hand hochgezählt werden.
- **`?action=version`** (öffentlich, ohne Herkunft, antwortet auch bei kaputter `config.php`):
  `{"ok":true,"version":"…","files":{"index.php":"…","mailtest.php":"…"|null,"data/.htaccess":"…"},"config_problems":[],"php":"8.3"}`
  `config_problems` nennt nur **Namen** von Einstellungen, nie Werte: `to` (keine gültige Adresse), `from`, `secret` (zu kurz), `allowed_origins`, `transport`, `smtp` (kein Host), `data_dir… (not writable)`.
- **Im Browser:** `comment.js` vergleicht die `version` aus der Kommentarliste mit `data-version` am Formular. Weicht sie ab, steht in der Konsole „Kommentar-Endpunkt: Version … auf dem Server, erwartet …“ und `<html data-comment-endpoint="outdated">`. Besucher*innen merken nichts.
- **Beim Deployment** warnt `pages.yml`, wenn der Webspace nicht auf dem Stand ist (bricht nicht ab).

#### Automatisch: GitHub Action „Kommentar-Endpunkt hochladen“

`.github/workflows/comment-deploy.yml` lädt den Endpunkt nach jedem Push auf `main` hoch, der `_server/comment/comment.php`, `mailtest.php`, `_scripts/check_comment_backend.rb`, `_scripts/deploy_comment_endpoint.sh` oder den Workflow selbst ändert (README, Changelog, `api.yml`, Tests und `config.example.php` landen nicht auf dem Webspace und lösen nichts aus).

1. `check_comment_backend.rb --upload-plan` baut den Upload-Ordner in einem temporären Ordner (dieselbe Dateiliste wie `--sync`) und vergleicht jede Datei mit `?action=version`: hochgeladen wird **nur, was abweicht**. `mailtest.php` nur, wenn sie schon auf dem Webspace liegt (sie soll nach dem Mailtest gelöscht werden). Ohne Dateiliste vom Webspace (kaputte oder sehr alte `index.php`): `index.php` und `data/.htaccess`.
2. `_scripts/deploy_comment_endpoint.sh` verbindet sich per **FTP mit TLS** (Explicit AUTH TLS/FTPES, Port 21, `lftp`; TLS auch für die Datenverbindung, Zertifikat und Hostname werden geprüft) und bricht ab, wenn im Zielordner `config.php` oder `data/` fehlen – das erste Einrichten bleibt Handarbeit (README, „Einrichten“).
3. **Reihenfolge und halbe Dateien:** Jede Datei geht zuerst als `data/<name>.upload` hoch (in `data/`, das die `.htaccess` sperrt – nie aufrufbar) und wird dann an ihren Platz **umbenannt**; ein Umbenennen ersetzt die Datei auf einen Schlag, ein abgebrochener Upload lässt die alte Datei stehen. `data/.htaccess` und `mailtest.php` zuerst, `index.php` zuletzt. Lehnt der Server das Umbenennen auf eine bestehende Datei ab, wird die alte erst gelöscht (Warnung im Protokoll; kurz 404, nie ein halbes Skript).
4. **Nie angefasst:** `config.php`, alles in `data/` außer `.htaccess` (`comments/`, `used/`, `rate/`, `error.log`). Kein Spiegeln, nichts wird gelöscht.
5. Danach `ruby _scripts/check_comment_backend.rb` **ohne** `--nur-warnen`: Der Lauf schlägt fehl, wenn ein Hash nicht stimmt oder `config.php` Probleme meldet. Bis zu fünf Versuche im Abstand von 15 s, weil PHP kompilierte Skripte (opcache) noch ein paar Sekunden zwischenspeichert.

**Zugangsdaten** als Repository-Secrets (nur Falko kann sie anlegen; nie in Dateien, Commits, Issues oder Protokolle schreiben):

```bash
gh secret set FTP_HOST     -R falkorichter/ifsmb.de   # Server (ohne ftp://), fragt nach dem Wert
gh secret set FTP_USER     -R falkorichter/ifsmb.de
gh secret set FTP_PASSWORD -R falkorichter/ifsmb.de
gh secret set FTP_PATH     -R falkorichter/ifsmb.de   # Zielordner, hier /www/formsubmit/
```

Fehlen sie (Forks, andere Instanzen), überspringt der Workflow alles mit einem Hinweis und bleibt grün. Das Passwort bekommt `lftp` über eine Umgebungsvariable (`--env-password`), die Befehle über die Standardeingabe – nichts davon steht im Protokoll.

**Von Hand** (Actions → „Kommentar-Endpunkt hochladen“ → „Run workflow“, oder):

```bash
gh workflow run comment-deploy.yml -R falkorichter/ifsmb.de -f dry_run=true    # Probelauf: verbinden, Zielordner ansehen, Plan zeigen
gh workflow run comment-deploy.yml -R falkorichter/ifsmb.de -f dry_run=false   # wirklich hochladen und prüfen
gh run watch -R falkorichter/ifsmb.de                                           # Protokoll verfolgen
```

Lokal geht dasselbe mit `FTP_HOST=… FTP_USER=… FTP_PASSWORD=… FTP_PATH=/www/formsubmit/ _scripts/deploy_comment_endpoint.sh --dry-run` (braucht `lftp`). **Zertifikat:** Vor dem Verbinden prüft das Skript das Zertifikat des Servers selbst (Schritt „Zertifikat des Servers prüfen“ im Protokoll):
- **Gilt es nicht für `FTP_HOST`** (bei geteiltem Webspace meist auf den Servernamen des Hosters ausgestellt, nicht auf die eigene Domain), bricht es ab und nennt die Namen, für die es gilt – dann das Secret `FTP_HOST` auf einen davon setzen (gleicher Server, gleiche Zugangsdaten).
- **Schickt der Server keine Zwischenzertifikate** (lftp meldet sonst „The certificate issuer is unknown“), holt das Skript sie wie ein Browser über die Adresse im Zertifikat (AIA, „CA Issuers“), prüft sie mit `openssl verify` gegen die Stammzertifikate des Systems und den Hostnamen und gibt sie nur dann an lftp (`ssl:ca-file`). Eine gefälschte Antwort beim Nachladen fällt bei der Prüfung durch.

Die Prüfung in lftp (`ssl:verify-certificate`, `ssl:check-hostname`) bleibt immer an – nie abschalten.

#### Von Hand

```bash
# 1. Upload-Ordner auf den Stand des Repositorys bringen (index.php, data/.htaccess, leere data/used, data/rate;
#    config.php und gespeicherte Kommentare bleiben, mailtest.php nur, wenn sie schon dort liegt) und prüfen
ruby _scripts/check_comment_backend.rb --sync <upload-ordner>
# 2. den ganzen Ordner per FTP nach /www/formsubmit/ hochladen (data/ mit Schreibrechten, siehe README)
# 3. noch einmal prüfen – Upload-Ordner und Webspace
ruby _scripts/check_comment_backend.rb <upload-ordner>
#   Repository: index.php = 1a2b3c4d5e6f (_server/comment/comment.php)
#   Upload-Ordner …:  index.php 1a2b3c4d5e6f ✓ · mailtest.php fehlt (optional) · data/.htaccess fa28d421a28e ✓
#   Webspace …:       index.php 1a2b3c4d5e6f ✓ · … · config.php in Ordnung ✓ · PHP 8.3
#   ✓ Frontend und Backend passen zusammen.
```

Ein ✗ bei einer Datei auf dem Webspace heißt: unvollständig oder alter Stand – noch einmal hochladen. „keine Dateiliste“ heißt: `index.php` fehlt, bricht mit einem PHP-Fehler ab (oft ein abgeschnittener Upload) oder ist älter als `?action=version`.

## Fehlersuche

| Symptom | Ursache | Abhilfe |
|---|---|---|
| HTTP 500 **ohne Inhalt** | PHP bricht vor dem Skript ab – meist eine zu alte PHP-Version | PHP 8 im Hosting-Panel wählen; Version prüfen mit einer Datei `<?php echo PHP_VERSION;` (danach löschen) |
| `{"ok":false,"error":"server"}` – auch ohne Origin | Startprüfung: `secret` fehlt/kürzer als 32 Zeichen, oder PHP darf `data/`, `data/used/`, `data/rate/` nicht anlegen/beschreiben | `config.php` prüfen; die drei Ordner per FTP anlegen, Rechte 777 |
| `{"ok":false,"error":"mail"}` beim Absenden (früher `server`) | `mail()` liefert `false`: sendmail fehlt, ist gesperrt oder lehnt Absender/Empfänger ab | `data/error.log` per FTP ansehen (Grund, PHP-Version, `sendmail_path` – keine Nachrichten, keine Adressen). `mailtest.php` (siehe unten) hochladen und aufrufen. Oft hilft: `from` = **existierendes Postfach** der Domain des Webspace; im Hosting-Panel Mailversand für PHP aktivieren. Ist das sendmail-Programm nicht ausführbar (so bei deadfalkon.de unter PHP 8.3-FPM): **`transport: "smtp"`** (siehe unten) |
| `origin` im Browser | Die Seite läuft unter einer Adresse, die nicht in `allowed_origins` steht (z. B. `www.`) | Adresse ergänzen |
| HTTP 503 | Webspace startet neu (z. B. nach PHP-Wechsel) | ein paar Minuten warten |
| Mails im Spam | `from` gehört nicht zur Domain des Webspace | eine Adresse der eigenen Domain als `from` |
| Fenster ohne Formular | `comments.endpoint` leer, JavaScript aus, oder Browser ohne `crypto.subtle` (nur über https/localhost) | – GitHub-Weg bleibt |

### Versand per SMTP (`transport: "smtp"`)

Funktioniert `mail()` auf dem Webspace nicht, meldet sich das Skript selbst bei einem Mailserver an – wie ein Mailprogramm, ohne Bibliothek (`stream_socket_client`, STARTTLS auf Port 587 oder TLS auf 465, `AUTH PLAIN`). In `config.php`:

```php
'transport' => 'smtp',
'smtp' => ['host' => 'mail.example.org', 'port' => 587, 'secure' => 'tls', 'user' => 'postfach@example.org', 'pass' => '…'],
```

Am besten das Postfach von `from` beim eigenen Hoster (der Mailserver steht im MX-Eintrag der Domain: `dig +short MX example.org`). Das Passwort steht nur in `config.php` auf dem Server. Fehler (z. B. `smtp: AUTH: 535 …`) landen ohne Passwort und Adressen in `data/error.log`. Getestet mit einem nachgebauten SMTP-Server (`test_endpoint.php`); die Verschlüsselung (STARTTLS und TLS) mit PHP 8.3 gegen einen echten Mailserver bis zur Anmeldung.

### Mailversand auf dem Webspace prüfen

Die Tests bauen den Webhoster nur nach. Ob dort wirklich Mails rausgehen, zeigt [`_server/comment/mailtest.php`](_server/comment/mailtest.php):

1. In `config.php` auf dem Server einen Schlüssel eintragen: `'mailtest_key' => '…'` (`php -r 'echo bin2hex(random_bytes(8));'`).
2. `mailtest.php` neben `index.php` hochladen und `https://<webspace>/<ordner>/mailtest.php` öffnen. Ohne Schlüssel zeigt es nur: PHP-Version, `transport`, `sendmail_path` und ob das Programm ausführbar ist, gesperrte Funktionen, `openssl`, die letzten Zeilen von `data/error.log` und einen Verbindungstest zum SMTP-Server (aus `config.php` oder dem MX-Eintrag der Absender-Domain; verschlüsselt, ohne Anmeldung – eine Ablehnung wie 530/550/554 ist hier richtig). Adressen sind in der Ausgabe maskiert.
3. Mit `?key=<schlüssel>` geht eine Testmail an `to` – per SMTP, wenn Zugangsdaten in `config.php` stehen, sonst über `mail()` mit und ohne `-f`.
4. Danach `mailtest.php` **löschen** und den Schlüssel aus `config.php` entfernen.

`mailtest.php` nutzt die Funktionen aus `index.php` (`COMMENT_ENDPOINT_FUNCTIONS_ONLY`), es gibt also keine zweite SMTP-Umsetzung. Getestet in `test_endpoint.php`. Vor dem Hochladen lässt es sich in Docker mit derselben PHP-Version ausprobieren (`php:8.3-cli` hat kein sendmail – zeigt also den Fehlerfall).

**Fall deadfalkon.de (Dezember 2026):** `mailtest.php` zeigte unter PHP 8.3-FPM `sendmail-Programm ausführbar: NEIN`, `mail()` lieferte immer `false`. Mit `transport: "smtp"` beim Mailserver des Hosters (MX der Domain, Port 587, STARTTLS) und dem Postfach von `from` kam die Testmail im Posteingang an.

## Ändern und entfernen

- **Schwieriger machen:** `difficulty` in `config.php` um 1 erhöhen verdoppelt die Rechenzeit im Browser (17 ≈ 1–2 s, 18 ≈ 2–4 s auf älteren Handys).
- **Anderer Webspace:** Skript dort einrichten, `comments.endpoint` in `_config.yml` ändern, Impressum nennt den Host automatisch.
- **Nur GitHub:** `comments.endpoint: ""` – das Formular verschwindet, alles andere bleibt.
- **Ganz entfernen:** `{% include comment-button.html … %}` aus `_layouts/default.html` und `_includes/verbindungen.html`, `{% include comment-count.html %}` aus den Layouts, `_plugins/comment_version.rb`, `_scripts/check_comment_backend.rb` und seinen Schritt in `pages.yml`, dann `_includes/comment-button.html`, `assets/js/comment.js`, `_server/comment/`, `_tests/e2e/comment.test.js`, die `comment.*`-Texte, den Absatz im Impressum, die Schritte in den Workflows und den Eintrag in `DEPENDENCIES.md`.
