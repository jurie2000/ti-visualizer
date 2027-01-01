export type Side = "right" | "left" | "below" | "above";

export interface Step {
  title: string;
  text: string;
  /** Umrandet wird jedes sichtbare Element, `canvas` steht für Geräte in der Mitte. */
  targets: string[];
  rail?: "left" | "right";
  side: Side;
}

const HEADER = ".tiv-header";

export const STEPS: Step[] = [
  {
    title: "Geräte holen",
    text: "Links liegen alle Komponenten, nach Gruppen sortiert. Fahr über das Symbol oder tippe es an, dann zieh ein Gerät auf die Fläche.",
    targets: [
      ".tiv-side--left .tiv-rail",
      ".tiv-overlaybar button:first-child",
    ],
    rail: "left",
    side: "right",
  },
  {
    title: "Bauen und verbinden",
    text: "Auf der Fläche steht dein Aufbau. Zieh vom Punkt an einem Gerät zu einem zweiten, um beide zu verbinden. Ein Klick auf ein Gerät zeigt seine Details und Aktionen.",
    targets: ["canvas"],
    side: "right",
  },
  {
    title: "Bereiche markieren",
    text: "Mit „Zone zeichnen“ rahmst du Praxis, Rechenzentrum oder Apotheke ein.",
    targets: [".tiv-drawbar--zone"],
    side: "below",
  },
  {
    title: "Auswahl, Ansicht, Sicherheit",
    text: "„Auswahl“ zeigt das gewählte Gerät, „Ansicht“ blendet Elemente ein und aus (in „Erweitert“ auch 3D), „Sicherheit prüfen“ listet Fehler und Warnungen auf.",
    targets: [
      ".tiv-side--right .tiv-rail",
      ".tiv-overlaybar button:not(:first-child)",
    ],
    rail: "right",
    side: "left",
  },
  {
    title: "Zurück und Zoom",
    text: "Hier machst du Schritte rückgängig, zoomst und holst mit „Übersicht“ alles ins Bild. Daneben ordnet „Sortieren“ die Geräte, in „Erweitert“ steht dort die „3D-Ansicht“.",
    targets: [".tiv-zoom__bar"],
    side: "above",
  },
  {
    title: "Einfach oder Erweitert",
    text: "„Einfach“ zeigt Geräte, Verbindungen und Zonen. „Erweitert“ bringt Gebäude, Räume, die 3D-Ansicht und Szenarien dazu.",
    targets: [`${HEADER} [role="group"][aria-label="Modus"]`],
    side: "below",
  },
  {
    title: "Sichern und nachschlagen",
    text: "Die Diskette zeigt, ob alles gespeichert ist. „Teilen“ gibt Link, QR-Code oder Datei aus. Im „Lexikon“ steht zu jeder Aktion, was du dafür brauchst.",
    targets: [
      `${HEADER} .tiv-save__state`,
      `${HEADER} .tiv-share-open`,
      `${HEADER} [data-lexicon]`,
    ],
    side: "below",
  },
  {
    title: "Jederzeit wieder ansehen",
    text: "Unter dem Fragezeichen startest du diese Einführung neu. Dort findest du auch Legende und Tastaturkürzel.",
    targets: [".tiv-help", "#tiv-help"],
    side: "left",
  },
];

/** Kurzform für die Hilfe-Übersicht (M-25); `drop` staffelt die Schilder unter der Kopfzeile. */
export const LABELS: {
  text: string;
  targets: string[];
  side: Side;
  drop?: number;
}[] = [
  {
    text: "Geräte holen",
    targets: [
      ".tiv-side--left .tiv-island",
      ".tiv-overlaybar button:first-child",
    ],
    side: "right",
  },
  {
    text: "Verbinden: von Punkt zu Punkt ziehen",
    targets: ["canvas"],
    side: "below",
  },
  {
    text: "Zonen zeichnen",
    targets: [".tiv-drawbar--zone"],
    side: "below",
  },
  {
    text: "Auswahl, Ansicht, Sicherheit prüfen",
    targets: [
      ".tiv-side--right .tiv-island",
      ".tiv-overlaybar button:not(:first-child)",
    ],
    side: "left",
  },
  {
    text: "Rückgängig, Zoom, Übersicht",
    targets: [".tiv-zoom__bar"],
    side: "above",
  },
  {
    text: "Speichern und Teilen",
    targets: [`${HEADER} .tiv-save__state`, `${HEADER} .tiv-share-open`],
    side: "below",
    drop: 20,
  },
  {
    text: "Einfach oder Erweitert",
    targets: [`${HEADER} [role="group"][aria-label="Modus"]`],
    side: "below",
    drop: 84,
  },
  {
    text: "Lexikon: Was brauche ich?",
    targets: [`${HEADER} [data-lexicon]`],
    side: "below",
    drop: 148,
  },
  {
    text: "Hilfe und Legende",
    targets: [".tiv-help"],
    side: "below",
    drop: 212,
  },
];
