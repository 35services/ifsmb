{%- comment -%}
  Template for a new project (_projects/). Params: team, partners, teil_von, verlinkt, persoenlich.
  JJJJ-MM-TT is replaced with today's date by JS when the button is clicked.
{%- endcomment -%}
---
title: "Name des Projekts"
summary: Ein bis zwei Sätze, worum es geht – erscheint auf der Projektkarte.
status: aktuell   # idee, anfrage, aktuell oder abgeschlossen (→ Archiv)
personal: {{ include.personal | default: false }}   # true = privates Projekt aus dem Team (Person unter team): nur im Teamprofil
start: JJJJ-MM-TT   # muss ein Datum sein, wird zum Sortieren genutzt
period: seit JJJJ   # Text, z. B. „seit 2026“ oder „Herbst 2026“
location:   # z. B. „Kurt-Tucholsky-Grundschule, Moabit“ – keine Wohnadressen
event_tag:   # eigenes Stichwort (nie ein allgemeines wie 35services): Beiträge und Termine mit diesem Stichwort erscheinen hier
part_of:{% if include.part_of %} [{{ include.part_of }}]{% endif %}   # leer lassen! Nur für Teilprojekte: [dateiname-des-elternprojekts] – erscheinen dann nicht in den Übersichten
related: []   # Dateinamen verwandter Projekte, z. B. [3d-druck-ag-ktg]
team: [{{ include.team }}]   # Team-Kürzel der Beteiligten
partners: [{{ include.partners }}]   # Namen aus _data/partners.yml, in Anführungszeichen
linked: [{{ include.linked }}]   # weitere Seiten, z. B. [/equipment/…/]
links:   # externe Links: Liste aus title, url und category (equipment, person, partner, event, post, project, challenge, press, link = beliebiger Link wie ein Instagram-Beitrag) – erscheinen unten bei „Verbindungen“ in der passenden Gruppe
image:   # Titelbild, z. B. /assets/images/projekte/<name>/01.jpg – ohne Metadaten
theme:   # Aussehen der Seite, leer = wie die ganze Website; ifsmb, offene-werkstaetten, rfflabs, slop oder augenrahmen (Liste: _data/themes.yml) – Besucher*innen können unten auf der Seite selbst wählen
social_media_preview_image:   # Vorschaubild beim Teilen (1200×630 px, ohne Metadaten), z. B. /assets/images/og-….jpg
short_link:   # Kurzlink /s/<code>/, z. B. ktg (Buchstaben, Ziffern, - und _) – leer = kein Kurzlink
encrypted: false   # true = Inhalt der Seite im Browser mit Passwort verschlüsseln
no_access_link: false   # true = bei verschlüsselten Seiten kein „🔗 Zugangslink“ (Passwort nie per URL)
follow_up:   # Wiedervorlage: Datum (z. B. 2027-01-15), an dem du dir das wieder ansehen willst – erscheint auf /wiedervorlage/; leer = keine
uuid: UUID-NEU   # zufällige Kennung für die Gelesen-Markierung – wird beim Klick erzeugt, nicht ändern
---

Beschreibung des Projekts in Markdown: Ziel, Stand, was gebraucht wird. Dateiname oben anpassen: kurzer Name mit Bindestrichen.
