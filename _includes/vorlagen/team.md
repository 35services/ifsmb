{%- comment -%}
  Template for a new team profile (_team/). No params.
{%- endcomment -%}
---
title: Vorname Nachname   # Anzeigename – der Dateiname (vorname-nachname) ist das Team-Kürzel für team/author/owner_team
role: Rolle im Makespace   # erscheint unter dem Namen, z. B. „hilft in der KTG-AG“
order: 50   # Reihenfolge auf /team/, kleiner = weiter vorne
not_in_team: false   # true = eigene Seite unter /team/<kürzel>/ und überall verlinkbar (team, author, owner_team, verlinkt), aber nicht auf /team/ gelistet
photo:   # /assets/images/team/<kürzel>-480w.jpg – nur mit Erlaubnis, ohne Metadaten; leer = kein Foto
photo_2x:   # optional: doppelt so großes Foto für scharfe Bildschirme
photo_icon:   # optional: rundes Mini-Foto (48 px) für die Kalenderseite
photo_credit:   # Bildnachweis – Pflicht bei Fremdfotos (Presse, Agentur)
links:   # Links zur Person (GitHub, Website …): Liste aus title, url und optional category (equipment, person, partner, event, post, project, challenge, press, link)
#  - title: GitHub
#    url: https://github.com/…
linked: []   # weitere Seiten, z. B. [/projects/3d-druck-ag-ktg/]
theme:   # Aussehen der Seite, leer = wie die ganze Website; ifsmb, offene-werkstaetten, rfflabs, slop oder augenrahmen (Liste: _data/themes.yml) – Besucher*innen können unten auf der Seite selbst wählen
social_media_preview_image:   # Vorschaubild beim Teilen (1200×630 px, ohne Metadaten), z. B. /assets/images/og-….jpg
short_link:   # Kurzlink /s/<code>/, z. B. ktg (Buchstaben, Ziffern, - und _) – leer = kein Kurzlink
encrypted: false   # true = Inhalt der Seite im Browser mit Passwort verschlüsseln
no_access_link: false   # true = bei verschlüsselten Seiten kein „🔗 Zugangslink“ (Passwort nie per URL)
follow_up:   # Wiedervorlage: Datum (z. B. 2027-01-15), an dem du dir das wieder ansehen willst – erscheint auf /wiedervorlage/; leer = keine
uuid: UUID-NEU   # zufällige Kennung für die Gelesen-Markierung – wird beim Klick erzeugt, nicht ändern
---

Kurzer Text über die Person in Markdown: was sie macht und womit sie im Makespace hilft. Keine Wohnadresse, keine privaten E-Mail-Adressen. Dateiname oben anpassen: vorname-nachname.
