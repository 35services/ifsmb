# Changelog – Kommentar-Endpunkt

Änderungen am Server-Teil von „💬 Frage oder Kommentar?“ (`_server/comment/`, auf dem Webspace `index.php`). Die Website hat ihr eigenes Changelog (`CHANGELOG.md` im Hauptordner); hier steht nur, was den Webspace betrifft – also alles, was ein neues Hochladen nötig macht.

Format nach [Keep a Changelog](https://keepachangelog.com/de/1.0.0/). Die Versionen sind die **API-Version** aus `api.yml` und `COMMENT_API_VERSION` in `comment.php` ([Semantic Versioning](https://semver.org/lang/de/)):

- **MAJOR** – kann eine bestehende Website brechen: Aktion oder Antwortfeld entfernt, Typ geändert, Pflichtfeld neu, Feld kürzer.
- **MINOR** – neue Aktionen, Felder oder Einstellungen; alte Websites funktionieren weiter.
- **PATCH** – Fehler behoben, ohne dass sich die API ändert.

`ruby _scripts/check_comment_api.rb` prüft, dass Version, `api.yml`, `comment.php` und dieser Changelog zusammenpassen und eine inkompatible Änderung die Hauptversion erhöht. Welche Datei gerade auf dem Webspace liegt: `ruby _scripts/check_comment_backend.rb` (Prüfsumme, unabhängig von der API-Version).

Jeder Abschnitt nennt, **was beim Hochladen zu tun ist**.

## [Unreleased]

## [2.0.0] – 2026-12-15

Pull Request #497. **Hochladen:** `index.php` (neu); in `config.php` darf `to` jetzt eine Liste sein – eine solche `config.php` **nur zusammen mit dieser `index.php`** hochladen. Danach `ruby _scripts/check_comment_backend.rb <upload-ordner>`.

### Hinzugefügt
- `?action=version` (ohne Herkunftsprüfung, antwortet auch bei unvollständiger `config.php`): API-Version (`api`), Prüfsumme von `index.php` (`version`), Prüfsummen aller Dateien im Ordner (`files`: `index.php`, `mailtest.php`, `data/.htaccess`), Namen fehlender oder falscher Einstellungen (`config_problems`), PHP-Version.
- `?action=comments` liefert zusätzlich `version` – die Website vergleicht sie mit der erwarteten und warnt in der Browser-Konsole.
- `to` in `config.php`: mehrere Empfänger*innen (mit Komma oder als Liste); alle bekommen die Links zum Freigeben und Löschen. SMTP schickt ein `RCPT TO` je Adresse; eine abgelehnte Adresse hält die anderen nicht auf (`data/error.log`: „1 of 2 recipients rejected“).
- `api.yml`: Beschreibung der HTTP-API; dieser Changelog.

### Geändert
- `?action=comments` räumt `data/` nicht mehr auf (die Website fragt jetzt bei jedem Seitenaufruf, das soll billig bleiben); aufgeräumt wird bei den anderen Anfragen.
- Ohne gültige Empfängeradresse antwortet das Senden mit `server` und schreibt „no valid recipient“ ins Protokoll.

### Entfernt
- **`?action=export`** (alle freigegebenen Kommentare für das Bauen der Website). Die Website lädt Kommentare jetzt per JavaScript; eine ältere Website, die noch beim Bauen abholt, baut ohne Kommentare weiter (nur eine Warnung). Deshalb Hauptversion 2.

## [1.1.0] – 2026-12-15

Pull Request #492. **Hochladen:** `index.php`; in `config.php` optional `base_url` und `pending_days`; `data/` braucht Schreibrechte für `data/comments/`.

### Hinzugefügt
- Öffentliche Kommentare: Formularfeld `publish=1` speichert den Kommentar als `data/comments/<seiten-uuid>/<id>.json` (ohne E-Mail-Adresse), die Mail enthält signierte Links zum Freigeben und Löschen.
- `?action=moderate` (Links aus der Mail): GET zeigt den Kommentar und einen Knopf, POST gibt frei oder löscht.
- `?action=comments&uuid=…`: freigegebene Kommentare einer Seite.
- `?action=export`: alle freigegebenen Kommentare (für das Bauen der Website; in 2.0.0 entfernt).
- Nicht freigegebene Kommentare werden nach `pending_days` (60) Tagen gelöscht.

## [1.0.1] – 2026-12-14

Pull Request #476. **Hochladen:** `index.php`; bei nicht ausführbarem sendmail in `config.php` `transport: "smtp"` und `smtp` mit Zugangsdaten.

### Hinzugefügt
- `transport: "smtp"`: Versand mit eigener Anmeldung am Mailserver (STARTTLS oder SSL), ohne sendmail.
- `envelope_from`: Absender als Umschlag-Absender (`sendmail -f`).
- `mailtest.php` zum Prüfen des Mailversands auf dem Webspace.

### Behoben
- Auf dem Webspace (PHP 8.3-FPM) kam nur `{"ok":false,"error":"server"}`, weil `mail()` scheiterte. Jetzt gibt es dafür den eigenen Fehler `mail` und den Grund in `data/error.log`.

## [1.0.0] – 2026-12-13

Pull Request #466. Erste Version.

### Hinzugefügt
- `?action=challenge`: signierte Rechenaufgabe (Proof of Work) gegen Spam.
- POST: Kommentar mit Name, E-Mail, Seite, Titel, Art, uuid und Microdata, weitergeleitet per `mail()`.
- Schutz: Herkunft (CORS), Mindest- und Höchstalter der Aufgabe, jede nur einmal, Honeypot-Feld, höchstens `max_links` Links, `rate_limit` Nachrichten pro Stunde und IP (nur als Hash gespeichert).

[Unreleased]: https://github.com/falkorichter/ifsmb.de/compare/main...HEAD
[2.0.0]: https://github.com/falkorichter/ifsmb.de/pull/497
[1.1.0]: https://github.com/falkorichter/ifsmb.de/pull/492
[1.0.1]: https://github.com/falkorichter/ifsmb.de/pull/476
[1.0.0]: https://github.com/falkorichter/ifsmb.de/pull/466
