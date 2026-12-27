# TI Visualizer

Der TI Visualizer ist ein Baukasten im Browser, mit dem du die deutsche **Telematikinfrastruktur (TI)** nachbaust und verstehst. Die TI ist das geschützte Netz des Gesundheitswesens.

**[App öffnen](https://jurie2000.github.io/ti-visualizer/)** (ohne Anmeldung und Installation)

![Eine Arztpraxis auf der Canvas: PVS, Kartenterminals und Konnektor sind über den VPN-Zugangsdienst mit den Fachdiensten der TI verbunden](docu/bilder/canvas.png)

## Was du damit machen kannst

- **Bauen:** Ziehe Geräte auf die Canvas und verbinde sie. Bei einer ungültigen Verbindung erklärt die App, warum sie nicht geht.
- **Simulieren:** Verfolge Schritt für Schritt, wie zum Beispiel ein E-Rezept entsteht und in die TI gelangt.
- **In 3D ansehen:** Drehe Gebäude, Stockwerke und Räume frei und verfolge die Kabel von Raum zu Raum.
- **Szenarien erzählen:** Verbinde mehrere Aktionen zu einer Geschichte, etwa vom Rettungswagen bis zum Arztbrief, und spiele sie im Plan oder in 3D ab.
- **Nachschlagen:** Das Lexikon erklärt jede Komponente mit ihren typischen Störungen und zeigt, was jede Aktion an Komponenten und Verbindungen braucht.
- **Prüfen:** Die Sicherheitsprüfung zeigt Fehler im Aufbau und wie du sie behebst.
- **Speichern:** Sichere deinen Aufbau als Datei und öffne ihn in jedem Browser wieder.

### Simulation

![Simulation „E-Rezept ausstellen“, Schritt 7 von 10: Die Ärztin oder der Arzt unterschreibt das Rezept mit dem HBA im Kartenterminal](docu/bilder/simulation.png)

### Lexikon

![Lexikoneintrag „Konnektor“ mit Aufgabe, Standort, Verbindungen und typischer Störung](docu/bilder/lexikon.png)

### Sicherheitsprüfung

![Sicherheitsprüfung mit dem Befund, dass ein Kartenterminal ausgefallen ist](docu/bilder/sicherheitspruefung.png)

## In drei Schritten starten

1. Öffne in der App das Preset „Arztpraxis Dr. Behrens“.
2. Wähle den Arbeitsplatz-PC aus.
3. Starte rechts die Aktion „E-Rezept ausstellen“.

Wer lieber selbst baut, beginnt mit dem Tutorial auf der Startseite.

## Als App installieren

### Aus dem Browser

Die installierte Web-App startet ohne Internet und meldet neue Versionen.

- **iPhone und iPad:** Öffne die [App](https://jurie2000.github.io/ti-visualizer/) in Safari, tippe auf Teilen und dann auf „Zum Home-Bildschirm“.
- **Android, Mac und Windows:** Öffne die App in Chrome oder Edge und wähle auf der Startseite „Installieren“.

Auf iPhone und iPad hat die installierte App einen eigenen Speicher. Einen Aufbau aus Safari übernimmst du als Datei.

### Für Mac und Windows

Lade unter [Releases](https://github.com/jurie2000/ti-visualizer/releases) die Datei für dein System herunter: `.dmg` für den Mac (Apple Silicon oder Intel) oder den Installer `.exe` für Windows. Die App läuft offline und speichert Dateien über die Dialoge des Systems.

Die App ist nicht signiert und beim ersten Start blockiert dein System sie:

- **Mac:** Öffne die App einmal, bestätige die Warnung und wähle dann in den Systemeinstellungen unter „Datenschutz & Sicherheit“ „Dennoch öffnen“.
- **Windows:** Wähle in SmartScreen „Weitere Informationen“ und dann „Trotzdem ausführen“. Ist „Smart App Control“ aktiv, startet die App nicht. Nutze dann die Web-App.

## Lokal starten

Du brauchst [Node.js](https://nodejs.org/) 22 und [pnpm](https://pnpm.io/).

```bash
git clone https://github.com/jurie2000/ti-visualizer.git
cd ti-visualizer
pnpm install
pnpm dev
```

Für die App brauchst du zusätzlich [Rust](https://www.rust-lang.org/tools/install) und die [Voraussetzungen von Tauri](https://v2.tauri.app/start/prerequisites/). Dann startet `pnpm tauri dev` die App.

## Dokumentation

- [Regelwerk](docu/001-ti-visualizer-baukasten/regelwerk.md): Geräte, Verbindungen, Abläufe und Prüfregeln mit Beleg
- [Architektur](docu/001-ti-visualizer-baukasten/architektur.md): Aufbau der App und Dateiformat
- [Quellen](docu/001-ti-visualizer-baukasten/quellen.md): Spezifikationen der gematik und weitere Belege

## Hinweis

Der TI Visualizer ist ein Lernwerkzeug mit vereinfachten Abläufen und kein Angebot der gematik GmbH. Er entsteht im Rahmen einer Bachelorarbeit, siehe [Impressum](IMPRESSUM.md).

## Lizenz

[MIT](LICENSE) © 2026 Justin Riedel
