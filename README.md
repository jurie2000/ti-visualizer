<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docu/bilder/kopf-dunkel.svg">
    <img src="docu/bilder/kopf-hell.svg" alt="TI Visualizer" width="100%">
  </picture>
</h1>

**Der TI Visualizer ist ein Baukasten im Browser, mit dem du die deutsche Telematikinfrastruktur (TI) nachbaust, simulierst und in 3D ansiehst.** Die TI verbindet Praxen, Kliniken und Apotheken mit Diensten wie E-Rezept und ePA. Wie Konnektor, Kartenterminal und Fachdienste zusammenspielen, beschreiben viele einzelne Spezifikationen. Der TI Visualizer zeigt es in einem Bild, das du selbst verändern kannst.

<h3 align="center"><a href="https://jurie2000.github.io/ti-visualizer/">App im Browser öffnen</a></h3>

<p align="center">Ohne Anmeldung, auf Computer, Tablet und Handy</p>

<p align="center">
  <a href="https://github.com/jurie2000/ti-visualizer/actions/workflows/deploy.yml"><img src="https://img.shields.io/github/actions/workflow/status/jurie2000/ti-visualizer/deploy.yml?branch=main&style=flat&label=Build&labelColor=2e211a" alt="Build-Status"></a>
  <a href="https://sonarcloud.io/summary/overall?id=jurie2000_ti-visualizer"><img src="https://img.shields.io/sonar/quality_gate/jurie2000_ti-visualizer?server=https%3A%2F%2Fsonarcloud.io&style=flat&label=Quality%20Gate&labelColor=2e211a" alt="Quality Gate bei SonarQube Cloud"></a>
  <a href="https://sonarcloud.io/component_measures?id=jurie2000_ti-visualizer&metric=coverage"><img src="https://img.shields.io/sonar/coverage/jurie2000_ti-visualizer?server=https%3A%2F%2Fsonarcloud.io&style=flat&label=Testabdeckung&labelColor=2e211a" alt="Testabdeckung"></a>
  <a href="https://github.com/jurie2000/ti-visualizer/releases"><img src="https://img.shields.io/github/v/release/jurie2000/ti-visualizer?style=flat&label=Release&labelColor=2e211a&color=944d1e" alt="Aktuelles Release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Lizenz-MIT-944d1e?style=flat&labelColor=2e211a" alt="Lizenz: MIT"></a>
</p>

<p align="center"><img src="docu/bilder/szenario.gif" alt="Szenario „Notaufnahme“ in 3D: Der Rettungswagen bringt einen Patienten ins Klinikum, danach liest die Notaufnahme seine Notfalldaten" width="100%"></p>

<p align="center">
  <a href="#funktionen">Funktionen</a> ·
  <a href="#ausprobieren">Ausprobieren</a> ·
  <a href="#installieren">Installieren</a> ·
  <a href="#architektur">Architektur</a> ·
  <a href="#entwicklung">Entwicklung</a> ·
  <a href="#mitwirken">Mitwirken</a>
</p>

## Funktionen

- **Bauen:** 48 Komponenten der TI auf die Fläche ziehen und verbinden. Passt eine Verbindung nicht, erklärt die App den Grund.
- **Simulieren:** Abläufe wie das E-Rezept Schritt für Schritt verfolgen, mit Erklärung und Fundstelle in der Spezifikation.
- **In 3D erleben:** Gebäude, Stockwerke und Räume frei drehen und ganze Szenarien abspielen.
- **Verstehen:** Im Lexikon nachschlagen und mit der Sicherheitsprüfung Fehler im Aufbau finden.
- **Teilen:** Ein Projekt als QR-Code, Link oder Datei weitergeben und auf dem Handy vorführen.

### Den Aufbau als Plan sehen

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docu/bilder/plan-dunkel.png">
  <img src="docu/bilder/plan-hell.png" alt="Plan einer Arztpraxis: PC, Kartenterminals und Konnektor sind über den VPN-Zugangsdienst mit den Fachdiensten der TI verbunden">
</picture>

### Einen Ablauf Schritt für Schritt verfolgen

<p align="center"><img src="docu/bilder/e-rezept.gif" alt="Simulation „E-Rezept ausstellen“: Ein Paket wandert vom PC über Switch und Konnektor in die TI, unten steht die Erklärung zu jedem Schritt" width="100%"></p>

### Nachschlagen, prüfen, teilen

<table>
  <tr>
    <td width="50%"><img src="docu/bilder/lexikon.png" alt="Lexikon mit 48 Komponenten, geöffnet ist der Eintrag „Konnektor“"><br><b>Lexikon:</b> jede Komponente mit Aufgabe, Verbindungen und typischer Störung</td>
    <td width="50%"><img src="docu/bilder/sicherheitspruefung.png" alt="Sicherheitsprüfung mit dem Befund, dass ein Kartenterminal ausgefallen ist"><br><b>Sicherheitsprüfung:</b> Fehler im Aufbau und wie du sie behebst</td>
  </tr>
  <tr>
    <td width="50%"><img src="docu/bilder/teilen.png" alt="Fenster „Projekt teilen“ mit QR-Code, daneben dasselbe Klinikum in der Ansicht auf dem Handy"><br><b>Teilen:</b> QR-Code scannen und das Projekt auf dem Handy abspielen</td>
    <td width="50%"><img src="docu/bilder/tablet.png" alt="Szenario „Notaufnahme“ in 3D auf dem iPad"><br><b>Tablet:</b> bauen, simulieren und Szenarien abspielen per Touch</td>
  </tr>
</table>

## Ausprobieren

1. Öffne die [App](https://jurie2000.github.io/ti-visualizer/) und wähle das Preset „Arztpraxis Dr. Behrens“.
2. Klicke auf den Arbeitsplatz-PC.
3. Starte die Aktion „E-Rezept ausstellen“.

Wer lieber selbst baut, beginnt mit dem Tutorial auf der Startseite.

## Installieren

Die App läuft ohne Installation im Browser. Installiert startet sie auch ohne Internet.

<details>
<summary><b>iPhone und iPad</b></summary>

1. Öffne die [App](https://jurie2000.github.io/ti-visualizer/) in Safari.
2. Tippe auf Teilen und dann auf „Zum Home-Bildschirm“.
3. Starte den TI Visualizer über das neue Symbol.

Die installierte App hat einen eigenen Speicher. Speichere einen vorhandenen Aufbau in Safari als Datei und öffne sie in der App.

</details>

<details>
<summary><b>Android, Mac und Windows aus dem Browser</b></summary>

1. Öffne die [App](https://jurie2000.github.io/ti-visualizer/) in Chrome oder Edge.
2. Wähle auf der Startseite „Installieren“ und bestätige die Nachfrage des Browsers.
3. Starte den TI Visualizer wie jede andere App.

Neue Versionen meldet die App selbst. Mit „Neu laden“ wechselst du, dein Aufbau bleibt erhalten.

</details>

<details>
<summary><b>Programm für Mac und Windows</b></summary>

Unter [Releases](https://github.com/jurie2000/ti-visualizer/releases) liegen `.dmg`-Dateien für den Mac (Apple Silicon und Intel) und ein Installer für Windows. Version 0.1.0 hat den Stand vom 23.12.2026, die Web-App ist neuer.

Das Programm ist nicht signiert, deshalb blockiert dein System den ersten Start:

- **Mac:** Öffne die App einmal, bestätige die Warnung und wähle in den Systemeinstellungen unter „Datenschutz & Sicherheit“ „Dennoch öffnen“.
- **Windows:** Wähle in SmartScreen „Weitere Informationen“ und dann „Trotzdem ausführen“. Ist „Smart App Control“ aktiv, startet das Programm nicht. Nutze dann die Web-App.

</details>

## Architektur

```mermaid
flowchart TB
    ui["Oberfläche<br/>React, React Flow, three.js"] --> stores["Stores<br/>Zustand"]
    stores --> persistenz["Persistenz<br/>geprüft mit Zod"]
    stores --> engine["Engines<br/>Regeln, Simulation, Prüfung<br/>reines TypeScript"]
    stores --> katalog[("Katalog<br/>JSON")]
    persistenz <--> ziel[/"Datei, Link, Browser-Speicher"/]
```

| Entscheidung | Vorteil | Preis dafür |
|---|---|---|
| Kein eigener Server, die App läuft vollständig im Browser | Projekte bleiben beim Nutzer, der Betrieb braucht nur GitHub Pages | Kein gemeinsames Bearbeiten, zum Weitergeben dienen Datei und Link |
| Regeln und Simulation als reines TypeScript ohne React | Ohne Browser testbar, `dependency-cruiser` überwacht die Grenze in der CI | Zusätzliche Schicht zwischen Oberfläche und Logik |
| Geräte, Regeln und Abläufe als JSON-Katalog | Fachliches ändert sich ohne neuen Programmcode, die CI gleicht Katalog und Regelwerk ab | Schema und Regelwerk müssen mitgepflegt werden |
| Ein geteiltes Projekt steckt vollständig im Link | Kein Konto und keine Datenbank nötig, der Inhalt geht nicht an den Server | Lange Links und dichte QR-Codes bei großen Projekten |

**Tech-Stack:** TypeScript 6, React 19, React Flow, three.js, Zustand, Zod, Vite 8, Tauri 2, Vitest, Playwright, GitHub Actions, SonarQube Cloud

Mehr dazu: [Architektur](docu/001-ti-visualizer-baukasten/architektur.md) · [Regelwerk](docu/001-ti-visualizer-baukasten/regelwerk.md) · [Quellen](docu/001-ti-visualizer-baukasten/quellen.md)

## Entwicklung

Voraussetzungen: [Node.js](https://nodejs.org/) 22 und [pnpm](https://pnpm.io/). Eine `.env`-Datei ist nicht nötig.

```bash
git clone https://github.com/jurie2000/ti-visualizer.git
cd ti-visualizer
pnpm install
pnpm dev
```

Tests ausführen:

```bash
pnpm test                       # Unit-Tests mit Testabdeckung
pnpm exec playwright install    # einmalig: Browser für die E2E-Tests
pnpm e2e                        # E2E-Tests
```

Bei jedem Pull Request laufen Lint, Typprüfung, Unit-Tests, SonarQube, Build und E2E-Tests mit Prüfung der Barrierefreiheit.

Das Programm für Mac und Windows startet mit `pnpm tauri dev`. Dafür brauchst du zusätzlich [Rust](https://www.rust-lang.org/tools/install) und die [Voraussetzungen von Tauri](https://v2.tauri.app/start/prerequisites/).

## Mitwirken

Fehler und Ideen bitte als [Issue](https://github.com/jurie2000/ti-visualizer/issues) melden, dort steht auch, was als Nächstes geplant ist. Wie ein Beitrag abläuft, beschreibt [CONTRIBUTING.md](CONTRIBUTING.md). Sicherheitslücken meldest du nach [SECURITY.md](SECURITY.md).

## Lizenz und Hinweis

[MIT](LICENSE) © 2026 Justin Riedel

Der TI Visualizer ist ein Lernwerkzeug mit vereinfachten Abläufen und kein Angebot der gematik GmbH. Er entsteht im Rahmen einer Bachelorarbeit, siehe [Impressum](IMPRESSUM.md).

## Autor

Justin Riedel · [GitHub](https://github.com/jurie2000) · [LinkedIn](https://linkedin.com/in/contact-riedel) · [contact.jriedel@gmail.com](mailto:contact.jriedel@gmail.com)
