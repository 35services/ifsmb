# Kommentar-Endpunkt (PHP)

Überblick, Tests und Fehlersuche: [`COMMENTS.md`](../../COMMENTS.md). Dieses Skript nimmt die Nachrichten aus „💬 Frage oder Kommentar?“ (`_includes/comment-button.html`, `assets/js/comment.js`) an und schickt sie per E-Mail weiter – auf einem eigenen PHP-Webspace, ohne Datenbank und ohne fremden Dienst. Jekyll veröffentlicht diesen Ordner nicht (Unterstrich am Anfang).

## Schutz gegen Spam

Alles auf dem eigenen Server, kein Captcha-Anbieter:

- **Rechenaufgabe (Proof of Work):** Der Browser holt eine signierte Aufgabe und sucht eine Zahl, deren SHA-256-Hash mit `difficulty` Null-Bits beginnt (bei 16 etwa eine Sekunde, läuft, während man tippt). Für Massenversand teuer.
- **Zeitfenster:** Die Aufgabe ist frühestens nach `min_seconds` (3 s) und höchstens `max_age` (2 h) gültig und nur einmal verwendbar.
- **Honigtopf:** Das unsichtbare Feld `website` muss leer bleiben (sonst „Erfolg“, aber keine Mail).
- **Herkunft:** Nur Seiten aus `allowed_origins` (CORS + `Origin`-Kopf, die Seiten-Adresse muss dazu passen).
- **Links:** höchstens `max_links` Links in der Nachricht.
- **Rate-Limit:** höchstens `rate_limit` Nachrichten pro Stunde und IP; gespeichert wird nur ein Hash der IP mit dem Geheimnis, nach einer Stunde gelöscht.

## Einrichten

Beispiel ifsmb.de: Endpunkt `https://deadfalkon.de/formsubmit/`.

1. Auf den Webspace in den Ordner `/formsubmit/` kopieren: `comment.php` **als `index.php`** (dann ist die Ordner-Adresse der Endpunkt) und `config.example.php` als `config.php`.
2. `config.php` ausfüllen: Empfänger `to` (eine Adresse, mehrere mit Komma oder eine Liste – alle können freigeben), Absender `from` (eine Adresse der eigenen Domain des Webspace, sonst landen die Mails im Spam), `allowed_origins` (`['https://ifsmb.de']`), `secret` (`php -r 'echo bin2hex(random_bytes(32)), "\n";'`).
3. `data_dir`: am besten außerhalb des Web-Ordners. Liegt er darin (Standard `data/` neben dem Skript), legt das Skript selbst eine `.htaccess` mit `Require all denied` hinein – das wirkt nur bei Apache; bei nginx den Ordner in der Server-Konfiguration sperren.
4. In `_config.yml` der Website `comments.endpoint` auf die Adresse setzen (`https://deadfalkon.de/formsubmit/`).
5. Prüfen: `ruby _scripts/check_comment_backend.rb` vergleicht jede Datei auf dem Webspace mit dem Repository und nennt fehlende oder falsche Einstellungen in `config.php` (nur Namen). Von Hand: `curl -s 'https://deadfalkon.de/formsubmit/?action=challenge'` (ohne Origin) antwortet `{"ok":false,"error":"origin"}` – richtig so. Mit `-H 'Origin: https://ifsmb.de'` kommt eine Aufgabe zurück. Dann auf der Website einen Kommentar absenden und das Postfach ansehen. `https://deadfalkon.de/formsubmit/data/` muss 403 oder 404 liefern.

## Testen

```bash
php _server/comment/test_endpoint.php
```

Startet das Skript mit einer Test-Konfiguration in einem temporären Ordner und prüft alle Regeln und den Versand über `mail()` mit nachgebautem sendmail und per SMTP gegen einen nachgebauten Mailserver (66 Fälle). Mehr – Browser-Test, Test von Hand, Prüfen auf dem Webspace, Fehlersuche – in [`COMMENTS.md`](../../COMMENTS.md).

Kommen keine Mails an: `mailtest.php` – siehe `COMMENTS.md` → „Mailversand auf dem Webspace prüfen“.

Öffentliche Kommentare (mit Haken im Formular) liegen unter `data/comments/`; die Mail enthält Links zum Freigeben und Löschen. Diese Links zeigen auf die Adresse des Skripts – hinter einem Proxy oder wenn sie falsch herauskommt, `base_url` in `config.php` setzen. Mehr in `COMMENTS.md` → „Öffentliche Kommentare“.

## API und Changelog

- [`api.yml`](api.yml): Beschreibung der HTTP-API (Aktionen, Parameter, Antworten, Fehlercodes) mit `api_version`.
- [`CHANGELOG.md`](CHANGELOG.md): jede API-Version mit dem, was beim Hochladen zu tun ist.
- `ruby _scripts/check_comment_api.rb`: Version, Changelog, Rückwärtskompatibilität gegenüber `main` und die echten Antworten des Skripts.

## Aktualisieren

**Automatisch:** Nach jedem Merge auf `main`, der `comment.php` oder `mailtest.php` ändert, lädt die GitHub Action „Kommentar-Endpunkt hochladen“ (`.github/workflows/comment-deploy.yml`, `_scripts/deploy_comment_endpoint.sh`) die geänderten Dateien per FTP mit TLS hoch – nie `config.php` und nichts aus `data/` außer `.htaccess` – und prüft danach mit `check_comment_backend.rb`, ob alle Hashes stimmen. Zugangsdaten als Repository-Secrets `FTP_HOST`, `FTP_USER`, `FTP_PASSWORD`, `FTP_PATH`; ohne sie wird nichts hochgeladen. Probelauf von Hand: `gh workflow run comment-deploy.yml -f dry_run=true`. Einzelheiten: `COMMENTS.md` → „Version prüfen und hochladen“. Das erste Einrichten (`config.php`, `data/`) bleibt Handarbeit.

**Von Hand** (ohne Secrets, andere Instanzen): bei jeder Änderung an `comment.php` (oder regelmäßig) den lokalen Upload-Ordner auf den Stand bringen, hochladen und prüfen:

```bash
ruby _scripts/check_comment_backend.rb --sync <upload-ordner>   # index.php, data/.htaccess; config.php und Kommentare bleiben
# Ordner per FTP hochladen
ruby _scripts/check_comment_backend.rb <upload-ordner>          # Upload-Ordner und Webspace – alles ✓?
```

`?action=version` liefert dafür die Hashes aller Dateien im Ordner; die Website erwartet genau die Version aus dem Repository und warnt in der Browser-Konsole, wenn der Webspace hinterherhängt. Mehr in `COMMENTS.md` → „Version prüfen und hochladen“.

## Antworten

`{"ok": true}` oder `{"ok": false, "error": …}` mit `origin`, `invalid`, `too_fast`, `expired`, `email`, `spam`, `rate_limited`, `mail` (Versand über `mail()` oder SMTP fehlgeschlagen – Grund in `data/error.log`; geht `mail()` auf dem Webspace nicht: `transport: "smtp"`, siehe `COMMENTS.md`), `server`. `assets/js/comment.js` zeigt bei `rate_limited` einen eigenen Hinweis, sonst einen allgemeinen mit Verweis auf GitHub.
