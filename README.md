# TI Visualizer

Der TI Visualizer ist ein Baukasten im Browser, mit dem du die deutsche **Telematikinfrastruktur (TI)** nachbaust und verstehst. Die TI ist das geschützte Netz des Gesundheitswesens.

**[App öffnen](https://jurie2000.github.io/ti-visualizer/)** (ohne Anmeldung und Installation)

![Eine Arztpraxis auf der Canvas: Praxissoftware, Kartenterminals und Konnektor sind über den VPN-Zugangsdienst mit den Fachdiensten der TI verbunden](docu/bilder/canvas.png)

## Was du damit machen kannst

- **Bauen:** Ziehe Geräte auf die Canvas und verbinde sie. Bei einer ungültigen Verbindung erklärt die App, warum sie nicht geht.
- **Simulieren:** Verfolge Schritt für Schritt, wie zum Beispiel ein E-Rezept entsteht und in die TI gelangt.
- **Nachschlagen:** Das Lexikon erklärt jede Komponente und ihre typischen Störungen.
- **Prüfen:** Die Sicherheitsprüfung zeigt Fehler im Aufbau und wie du sie behebst.
- **Speichern:** Sichere deinen Aufbau als Datei und öffne ihn in jedem Browser wieder.

### Simulation

![Simulation „E-Rezept ausstellen“, Schritt 5 von 8: Die Ärztin oder der Arzt unterschreibt das Rezept mit dem HBA im Kartenterminal](docu/bilder/simulation.png)

### Lexikon

![Lexikoneintrag „Konnektor“ mit Aufgabe, Standort, Verbindungen und typischer Störung](docu/bilder/lexikon.png)

### Sicherheitsprüfung

![Sicherheitsprüfung mit dem Befund, dass ein Kartenterminal ausgefallen ist](docu/bilder/sicherheitspruefung.png)

## In drei Schritten starten

1. Öffne in der App das Preset „Arztpraxis Dr. Behrens“.
2. Klicke mit der rechten Maustaste auf den Arbeitsplatz-PC.
3. Wähle „E-Rezept ausstellen“.

Wer lieber selbst baut, beginnt mit dem Tutorial auf der Startseite.

## Lokal starten

Du brauchst [Node.js](https://nodejs.org/) 22 und [pnpm](https://pnpm.io/).

```bash
git clone https://github.com/jurie2000/ti-visualizer.git
cd ti-visualizer
pnpm install
pnpm dev
```

## Dokumentation

- [Regelwerk](docu/001-ti-visualizer-baukasten/regelwerk.md): Geräte, Verbindungen, Abläufe und Prüfregeln mit Beleg
- [Architektur](docu/001-ti-visualizer-baukasten/architektur.md): Aufbau der App und Dateiformat
- [Quellen](docu/001-ti-visualizer-baukasten/quellen.md): Spezifikationen der gematik und weitere Belege

## Hinweis

Der TI Visualizer ist ein Lernwerkzeug mit vereinfachten Abläufen und kein Angebot der gematik GmbH. Er entsteht im Rahmen einer Bachelorarbeit, siehe [Impressum](IMPRESSUM.md).

## Lizenz

[MIT](LICENSE) © 2026 Justin Riedel
