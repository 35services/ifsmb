{%- comment -%}
  Template for a new press release (_press/). Params: tags, verlinkt.
  JJJJ-MM-TT is replaced with today's date by JS when the button is clicked.
{%- endcomment -%}
---
title: "Überschrift der Pressemitteilung"
subtitle:   # optionale Unterzeile
date: JJJJ-MM-TT
tags: [{{ include.tags }}]   # Stichworte, z. B. [ktg]
linked: [{{ include.linked }}]   # weitere Seiten, z. B. [/projects/…/]
links:   # externe Links: Liste aus title, url und category (equipment, person, partner, event, post, project, challenge, press, link = beliebiger Link wie ein Instagram-Beitrag) – erscheinen unten bei „Verbindungen“ in der passenden Gruppe
contact_name:   # leer = Pressekontakt aus _data/press.yml
contact_email_b64:   # E-Mail base64-kodiert: printf 'name@example.org' | base64
contact_email_display:   # E-Mail in lesbarer, verschleierter Form: name [at] example.org
theme:   # Aussehen der Seite, leer = wie die ganze Website; ifsmb, offene-werkstaetten, rfflabs, slop oder augenrahmen (Liste: _data/themes.yml) – Besucher*innen können unten auf der Seite selbst wählen
social_media_preview_image:   # Vorschaubild beim Teilen (1200×630 px, ohne Metadaten), z. B. /assets/images/og-….jpg
short_link:   # Kurzlink /s/<code>/, z. B. ktg (Buchstaben, Ziffern, - und _) – leer = kein Kurzlink
encrypted: false   # true = Inhalt der Seite im Browser mit Passwort verschlüsseln
no_access_link: false   # true = bei verschlüsselten Seiten kein „🔗 Zugangslink“ (Passwort nie per URL)
follow_up:   # Wiedervorlage: Datum (z. B. 2027-01-15), an dem du dir das wieder ansehen willst – erscheint auf /wiedervorlage/; leer = keine
uuid: UUID-NEU   # zufällige Kennung für die Gelesen-Markierung – wird beim Klick erzeugt, nicht ändern
---

**Berlin, JJJJ-MM-TT** – Erster Absatz mit dem Wichtigsten: wer, was, wann, wo, warum.

Weitere Absätze in Markdown. Dateiname oben anpassen: Datum und kurzer Titel mit Bindestrichen.
