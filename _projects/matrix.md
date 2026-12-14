---
title: Matrix
status: aktuell
start: 2026-12-08
period: seit 2026
event_tag: matrix
team: [falko-richter]
part_of: [vorstand-beim-vow]
personal: true
social_media_preview_image: /assets/images/projekte/matrix/01-social.jpg
uuid: cd13679e-4541-4b9d-973e-401bf5b2fdef
---

- [ ] SSO fixen
- [ ] resilience
- [ ] 40c3 chat?!?
  - [ ] post mortem

## Wichtige Reaktionen zu dem #40c3 incident:

> sollten wir uns bzgl. matrix-server config hilfe / beratung holen oder bekomnt das falko + dienstleister hin ?  
> .
> grundsätzlich wäre es wohl gut.
> -  so wenig kanäle, wie möglich öffentlich zu lassen . 
> - speicherung von dateien / chats auf z.b. 6 od. 12 monate zu beschränken.
> .
> damit lässt sich server-kapazität sparen.

> Ich stelle mir noch die Frage Aufwand-Nutzen … Lohnt sich der (scheinbar aufwändige & teure?) Betrieb einer eigenen Chatplattform überhaupt 🤔🤷‍♂️ (oder könnte man
> a) was anderes nutzen, Stichwort zuviele parallele Kanäle oder
> b) einen schon existierenden Server unterstützen und dann mitnutzen? … nur so als Gedanke 🫣)

> kommt halt auf die anzahl der leute an . und auf deren benutzer verhalten. ( wieviel kanäle hast du denn ? )
> 
> matrix.chat sollte mmn der hauptkanal sein (besser zu händeln als email) .
> den eigenen server find ich schon top. , und grundsätzlich richtig

## Erklärung

> Wir sind wieder online bei Matrix - Danke an an alle, die geholfen haben
> 
> "Hallo Zusammen,
> 
> die Matrix-Instanz vow.chat sollte wieder laufen. [...]
> 
> Ich würde mich über ein Feedback freuen, ob bei euch alles normal wieder läuft.
> 
> Wir mussten ganz schöne Kopfstände machen, um die ~60 Millionen Einträge rauszubekommen, da selbst das Löschen temporär einige GB an Speicher benötigt hat.
> 
> Viele liebe Grüße und einen schönen Abend," (schreibt unser Dienstleister)
> 
> Ich werde weiter am Ball bleiben, wie wir so etwas vermeiden können in Zukunft. Wenn ihr mehr wissen wollt, schreibt mir gerne eine DM (ist technisch evtl. auch ganz spannend)

### Antwort von M.V.
> joa das macht Spaß. Hab vor 2 Jahren auch mal eine 150GB Matrix DB auf nun ca. 7 GB runtergedampft. War gutes Stückchen Arbeit und viel hartnäckiger Datenplaque :D Also vielen Dank für's Cleanup!


> https://federationtester.matrix.org/api/report?server_name=vow.chat
> schau mal, Version 1.146.0
> das ist wirklich heftig alt


> - bei uns aufgeschlüsselt aktuell:
> - https://matrix.fablabchemnitz.de/ (der Matrix Server )
> - https://matrixmas.fablabchemnitz.de/ (Authentication Service Provider mit OIDC/LDAP/QR Code Login)
> - https://element.fablabchemnitz.de/ (Element Web)
> - https://matrixadmin.fablabchemnitz.de/login (element Server Suite zur Administration/allgemeine Übersicht) - Zugang nur im VPN/internen Netz

> - Installation ist seit jeher klassisch ohne sämtliche Container oder Verteilung auf x verschiedene Server. Das erlaubt eine gute Übersicht über Configs und lässt sich seit vielen Jahren super updaten ohne großen Aufwand. Ich konnte bis auf wenige Ausnahmen jedes Release sofort installieren.

> - Im Hintergrund hab ich diverse Cronjobs laufen, um PSQL-Scripts bzw. API-Requests laufen zu lassen - für Monitoring, Cleanup, etc.
> - beim VOW ist irgendso eine externe Abhängigkeit noch drin, soweit ich weiß
> - https://github.com/spantaleev/matrix-docker-ansible-deploy das hier nimmt der VOW. Das war zumindest bis vor wenigen Monaten immer noch viel zu oft outdated
> - https://github.com/element-hq/synapse/releases?page=6
> - unser VOW Server hat mehrere CVE-Schwächen, die immer noch aktiv sind

![Screenshot](/assets/images/projekte/matrix/01.jpg)
{: .gallery}
