# FinDocu-Server auf der Synology DS 925+

Danach läuft der FinDocu-Server rund um die Uhr auf der NAS. Bis Etappe 2 fertig ist, arbeitet die App noch wie bisher. Der Server kann aber schon eingerichtet und getestet werden.

**Was wo liegt** (alles im verschlüsselten Ordner `FinDocu`):

| Ordner | Inhalt |
|---|---|
| `Dokumente/2026/Rechnungen/2026-03-04 Strom Energie AG.pdf` | die Originale, normal lesbar |
| `Eingang/` | hier PDFs/Fotos hineinlegen (Finder, File Station, Scanner) – die App holt sie ab und sortiert sie ein; was nicht geht, landet in `Eingang/Fehler` |
| `Export/2026-12-15/` | jede Nacht alle Daten als Tabellen (CSV, öffnet sich in Excel/Numbers) und als Gesamtdatei |
| `_System/findocu.db` | die Datenbank des Servers |
| `_System/Sicherung/` | tägliche Kopie der Datenbank (30 Tage) |

## 1. Verschlüsselten Ordner anlegen
DSM › **Systemsteuerung › Freigegebener Ordner › Erstellen**
- Name: `FinDocu`, Speicherort: Volume 1
- **„Diesen freigegebenen Ordner verschlüsseln“** anhaken und ein Verschlüsselungs-Passwort festlegen
- Die angebotene **Schlüsseldatei (.key) sichern**, z. B. auf einen USB-Stick und in deinen Passwort-Manager. Ohne sie und ohne Passwort sind die Daten verloren.
- Damit der Ordner nach einem Neustart automatisch entsperrt wird: **Systemsteuerung › Freigegebener Ordner › Verschlüsselung › Schlüsselverwaltung** › Schlüsselspeicher einrichten › für `FinDocu` „Beim Hochfahren einhängen“.
- Zugriffsrechte: nur dein Benutzer (Lesen/Schreiben).

Ist der Ordner gesperrt, startet der Container nicht. So wird nie etwas unverschlüsselt abgelegt.

## 2. Programm auf die NAS legen
1. Am Mac im Projektordner: `npm run nas:paket` → auf dem Schreibtisch entsteht **FinDocu-NAS** (Server, KI-Funktionen `api/`, Web-Oberfläche `web/`).
2. In `docker-compose.yml` den **Claude-Schlüssel** eintragen (`ANTHROPIC_API_KEY=sk-ant-…`, derselbe wie in Vercel).
3. Container Manager ist schon installiert (Lernplattform). In der Freigabe **docker** den Ordner **findocu** anlegen und den **Inhalt** von „FinDocu-NAS“ hineinkopieren.

## 3. Projekt starten
**Container Manager › Projekt › Erstellen**
- Projektname: `findocu`
- Pfad: `/docker/findocu`
- Quelle: **Vorhandene docker-compose.yml verwenden**
- Web-Portal: nicht einrichten › **Fertig**

Der erste Start dauert 1–3 Minuten. Danach steht das Projekt auf „Wird ausgeführt“. Im Ordner `FinDocu` erscheinen `Dokumente`, `Export` und `_System`.

Der Server ist absichtlich nur auf der NAS selbst erreichbar (`127.0.0.1:8770`). Von außen geht es nur über Tailscale.

## 4. HTTPS über Tailscale
Einmalig in der Tailscale-Verwaltung (login.tailscale.com) › **DNS**: „MagicDNS“ und **„HTTPS Certificates“** aktivieren.

Dann per SSH auf die NAS:
1. DSM › Systemsteuerung › Terminal & SNMP › SSH aktivieren
2. Am Mac im Terminal: `ssh DEIN-BENUTZER@100.117.193.30`
3. `sudo tailscale serve --bg --https=8443 http://127.0.0.1:8770`
   (Port 8443, damit es nicht mit der Lernplattform kollidiert)
4. Kontrolle: `sudo tailscale serve status`

Test im Browser (Gerät mit Tailscale): **https://nas.taildd153b.ts.net:8443/nas/v1/status**
Es muss etwas wie `{"app":"FinDocu-NAS","version":"1.0.0","setup":true,…}` erscheinen. SSH kannst du danach wieder ausschalten.

## 5. App verbinden
In der App: **Einstellungen › Backup › Eigener Server (NAS)** › Adresse `https://nas.taildd153b.ts.net:8443` › **Verbindung prüfen**.
Beim ersten Mal legst du das Server-Passwort fest (mindestens 8 Zeichen) und lädst die Daten dieses Geräts hoch.
Jedes weitere Gerät meldet sich mit dem Passwort an und übernimmt den Stand der NAS. Geräte lassen sich einzeln abmelden.

Sobald ein Gerät verbunden ist, laufen auch KI-Auswertung, Wechselkurse und Kalender-Abo über die NAS (Einstellungen › Verbindung › „Verbindung prüfen“ zeigt es). Vercel wird dann nur noch für die Web-Adresse gebraucht – oder du öffnest FinDocu direkt unter `https://nas.taildd153b.ts.net:8443`.

## Updates
`npm run nas:paket` erneut ausführen, Inhalt nach `/docker/findocu` kopieren (ersetzen) › Container Manager › Projekt `findocu` › **Neu starten**. Ein Neubau ist nur nötig, wenn sich die `Dockerfile` ändert.

## Sicherung
Hyper Backup: den Ordner `FinDocu` mitsichern. Darin sind Datenbank, Dokumente und Exporte.

## Wenn etwas nicht geht
- Container startet nicht: Ist `FinDocu` entsperrt? Steht in `docker-compose.yml` der richtige Pfad (`/volume1/FinDocu`)? Der Pfad steht in File Station › Rechtsklick › Eigenschaften.
- `tailscale serve` meldet einen Fehler: HTTPS-Zertifikate in der Tailscale-Verwaltung aktiviert? Ist das Tailscale-Paket aktuell?
- Log ansehen: Container Manager › Container › `findocu` › Protokoll
