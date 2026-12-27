# TI Visualizer

Der TI Visualizer ist ein Baukasten im Browser, mit dem du die deutsche **Telematikinfrastruktur (TI)** nachbaust und verstehst. Die TI ist das geschützte Netz des Gesundheitswesens.

**[App öffnen](https://jurie2000.github.io/ti-visualizer/)** (ohne Anmeldung, auf Wunsch [als App](#als-app-installieren))

![Eine Arztpraxis auf der Canvas: PVS, Kartenterminals und Konnektor sind über den VPN-Zugangsdienst mit den Fachdiensten der TI verbunden](docu/bilder/canvas.png)

## Was du damit machen kannst

- **Bauen:** Ziehe Geräte auf die Canvas und verbinde sie. Bei einer ungültigen Verbindung erklärt die App, warum sie nicht geht.
- **Simulieren:** Verfolge Schritt für Schritt, wie zum Beispiel ein E-Rezept entsteht und in die TI gelangt.
- **In 3D ansehen:** Drehe Gebäude, Stockwerke und Räume frei und verfolge die Kabel von Raum zu Raum.
- **Szenarien erzählen:** Verbinde mehrere Aktionen zu einer Geschichte, etwa vom Rettungswagen bis zum Arztbrief, und spiele sie im Plan oder in 3D ab.
- **Nachschlagen:** Das Lexikon erklärt jede Komponente mit ihren typischen Störungen und zeigt, was jede Aktion an Komponenten und Verbindungen braucht.
- **Prüfen:** Die Sicherheitsprüfung zeigt Fehler im Aufbau und wie du sie behebst.
- **Speichern:** Sichere deinen Aufbau als Datei und öffne ihn in jedem Browser wieder.
- **Unterwegs nutzen:** Bediene die App per Touch auf Tablet und Handy, installiert auch ohne Internet.

### Szenarien

![Szenario „Notaufnahme“ in 3D: Der Rettungswagen bringt einen Patienten ins Klinikum, danach liest die Notaufnahme seine Notfalldaten](docu/bilder/szenario.gif)

Ein Szenario besteht aus Kapiteln: einer Ankunft, Aktionen an Arbeitsplätzen und dem Weg nach Hause. Fehlt ein Gerät oder ist es ausgefallen, hält das Szenario an und nennt den Grund.

So spielst du das Beispiel ab:

1. Öffne das Preset „Klinikum St. Anna“.
2. Wähle unten „3D-Ansicht“ und dann „Szenario“.
3. Wähle „Abspielen“.

Mit „Bearbeiten“ änderst du Texte und Reihenfolge, mit „Neu“ stellst du ein eigenes Szenario zusammen. Szenarien gibt es im Modus „Erweitert“, sie werden mit deinem Aufbau gespeichert.

![Szenario „Notaufnahme“ im Bearbeiten-Modus mit der Liste seiner Kapitel](docu/bilder/szenario-bearbeiten.png)

### 3D-Ansicht

![Klinikum St. Anna in 3D: geöffnetes Gebäude mit vier Stockwerken, Räumen, Geräten und Kabeln, daneben die Dienste der TI](docu/bilder/3d-ansicht.png)

Ein Klick auf ein Haus öffnet und schließt es. Die 3D-Ansicht gibt es im Modus „Erweitert“.

### Simulation

![Simulation „E-Rezept ausstellen“, Schritt 7 von 10: Die Ärztin oder der Arzt unterschreibt das Rezept mit dem HBA im Kartenterminal](docu/bilder/simulation.png)

### Lexikon

![Lexikoneintrag „Konnektor“ mit Aufgabe, Standort, Verbindungen und typischer Störung](docu/bilder/lexikon.png)

### Sicherheitsprüfung

![Sicherheitsprüfung mit dem Befund, dass ein Kartenterminal ausgefallen ist](docu/bilder/sicherheitspruefung.png)

### Tablet und Handy

![Drei Ansichten auf dem Handy: Aktionen eines Arbeitsplatz-PCs, laufende Simulation „E-Rezept ausstellen“ und das Klinikum in 3D](docu/bilder/handy.png)

Tippe ein Gerät an, um seine Aktionen zu sehen. Über „Verbinden“ und das Antippen des Ziels ziehst du eine Verbindung.

## In drei Schritten starten

1. Öffne in der App das Preset „Arztpraxis Dr. Behrens“.
2. Wähle den Arbeitsplatz-PC aus.
3. Starte rechts die Aktion „E-Rezept ausstellen“.

Wer lieber selbst baut, beginnt mit dem Tutorial auf der Startseite.

## Als App installieren

### Aus dem Browser

![Startseite mit dem Hinweis „Als App nutzen“ und dem Knopf „Installieren“](docu/bilder/installieren.png)

**iPhone und iPad**

1. Öffne die [App](https://jurie2000.github.io/ti-visualizer/) in Safari.
2. Tippe auf Teilen und dann auf „Zum Home-Bildschirm“.
3. Starte den TI Visualizer über das neue Symbol.

**Android, Mac und Windows**

1. Öffne die [App](https://jurie2000.github.io/ti-visualizer/) in Chrome oder Edge.
2. Wähle auf der Startseite „Installieren“ und bestätige die Nachfrage des Browsers.
3. Starte den TI Visualizer wie jede andere App.

Weiter einrichten musst du nichts:

- **Offline:** Nach dem ersten Öffnen mit Internet startet die App auch ohne Verbindung.
- **Neue Versionen:** Die App meldet sie. Mit „Neu laden“ wechselst du, dein Aufbau bleibt erhalten.
- **Vorhandener Aufbau:** Auf iPhone und iPad hat die installierte App einen eigenen Speicher. Speichere den Aufbau in Safari als Datei und öffne sie in der App.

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
