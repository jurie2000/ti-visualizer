// Architekturregeln. Aufruf: pnpm check:architektur
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "engine-ohne-npm-pakete",
      comment:
        "engine/ ist reine Logik: weder React noch andere Pakete (Tests ausgenommen).",
      severity: "error",
      from: { path: "^src/engine/", pathNot: "\\.test\\.ts$" },
      to: { dependencyTypes: ["npm", "npm-dev", "npm-peer", "npm-optional"] },
    },
    {
      name: "engine-ohne-store-persistence",
      comment: "engine/ kennt weder store/ noch persistence/ noch Oberfläche.",
      severity: "error",
      from: { path: "^src/engine/" },
      to: {
        path: "^src/(store|persistence|ui|learn|canvas|panels|dialogs|lexicon|viewer|app)/",
      },
    },
    {
      name: "engine-ohne-node-kern",
      comment: "Keine Node-Kernmodule in engine/.",
      severity: "error",
      from: { path: "^src/engine/", pathNot: "\\.test\\.ts$" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "engine-network-ohne-plan-flow",
      comment: "Geräte und Verbindungen kennen weder Räume noch Abläufe.",
      severity: "error",
      from: {
        path: "^src/engine/network/",
        pathNot: "\\.test\\.ts$",
      },
      to: { path: "^src/engine/(plan|flow)/" },
    },
    {
      name: "engine-plan-ohne-flow",
      comment: "Räume und Maße kennen keine Abläufe.",
      severity: "error",
      from: { path: "^src/engine/plan/", pathNot: "\\.test\\.ts$" },
      to: { path: "^src/engine/flow/" },
    },
    {
      name: "ui-nicht-direkt-persistence",
      comment: "Oberfläche greift nur über Stores auf persistence/ zu.",
      severity: "error",
      from: {
        path: "^src/(ui|learn|canvas|panels|dialogs|lexicon|viewer)/",
        pathNot: "\\.test\\.tsx?$",
      },
      to: { path: "^src/persistence/" },
    },
    {
      name: "schema-steht-allein",
      comment: "schema/ kennt keinen anderen Ordner aus src/.",
      severity: "error",
      from: { path: "^src/schema/", pathNot: "\\.test\\.tsx?$" },
      to: {
        path: "^src/(engine|persistence|store|ui|learn|canvas|panels|dialogs|lexicon|viewer|app|styles)/",
      },
    },
    {
      name: "persistence-ohne-store-oberflaeche",
      comment: "persistence/ kennt nur schema/ und engine/.",
      severity: "error",
      from: { path: "^src/persistence/", pathNot: "\\.test\\.tsx?$" },
      to: {
        path: "^src/(store|ui|learn|canvas|panels|dialogs|lexicon|viewer|app)/",
      },
    },
    {
      name: "store-ohne-oberflaeche",
      comment: "store/ kennt keine Oberfläche.",
      severity: "error",
      from: { path: "^src/store/", pathNot: "\\.test\\.tsx?$" },
      to: { path: "^src/(ui|learn|canvas|panels|dialogs|lexicon|viewer|app)/" },
    },
    {
      name: "ui-ohne-ansichten",
      comment: "ui/ sind gemeinsame Bausteine und kennen ihre Nutzer nicht.",
      severity: "error",
      from: { path: "^src/ui/", pathNot: "\\.test\\.tsx?$" },
      to: { path: "^src/(learn|canvas|panels|dialogs|lexicon|viewer|app)/" },
    },
    {
      name: "dialogs-ohne-ansichten",
      comment: "dialogs/ kennt die Ansichten nicht, die sie öffnen.",
      severity: "error",
      from: { path: "^src/dialogs/", pathNot: "\\.test\\.tsx?$" },
      to: { path: "^src/(learn|canvas|panels|lexicon|viewer|app)/" },
    },
    {
      name: "learn-ohne-ansichten",
      comment: "learn/ steht auf der Fläche und kennt sie nicht.",
      severity: "error",
      from: { path: "^src/learn/", pathNot: "\\.test\\.tsx?$" },
      to: { path: "^src/(canvas|panels|dialogs|lexicon|viewer|app)/" },
    },
    {
      name: "canvas-ohne-panels-seiten",
      comment: "canvas/ kennt weder panels/ noch Lexikon, Ansicht oder Editor.",
      severity: "error",
      from: { path: "^src/canvas/", pathNot: "\\.test\\.tsx?$" },
      to: { path: "^src/(panels|lexicon|viewer|app)/" },
    },
    {
      name: "panels-ohne-seiten",
      comment: "panels/ kennt weder Lexikon noch Ansicht noch Editor.",
      severity: "error",
      from: { path: "^src/panels/", pathNot: "\\.test\\.tsx?$" },
      to: { path: "^src/(lexicon|viewer|app)/" },
    },
    {
      name: "lexicon-ohne-ansichten",
      comment:
        "lexicon/ kennt weder Fläche und Panels noch Editor und Ansicht.",
      severity: "error",
      from: { path: "^src/lexicon/", pathNot: "\\.test\\.tsx?$" },
      to: { path: "^src/(learn|canvas|panels|viewer|app)/" },
    },
    {
      name: "app-nur-aus-main",
      comment:
        "Den Editor bindet nur main.tsx ein, auch viewer/ kennt ihn nicht.",
      severity: "error",
      from: {
        path: "^src/",
        pathNot: [
          "^src/app/",
          "^src/main\\.tsx$",
          "^src/styles/index\\.ts$",
          "\\.test\\.tsx?$",
        ],
      },
      to: { path: "^src/app/" },
    },
    {
      name: "viewer-nur-aus-main",
      comment:
        "Die Ansicht bindet nur main.tsx ein, auch app/ kennt sie nicht.",
      severity: "error",
      from: {
        path: "^src/",
        pathNot: [
          "^src/viewer/",
          "^src/main\\.tsx$",
          "^src/styles/index\\.ts$",
          "\\.test\\.tsx?$",
        ],
      },
      to: { path: "^src/viewer/" },
    },
    {
      name: "space-nur-nachladen",
      comment: "Die 3D-Ansicht samt three.js gehört nicht ins Hauptbündel.",
      severity: "error",
      from: {
        path: "^src/",
        pathNot: ["^src/canvas/space/", "\\.test\\.tsx?$"],
      },
      to: { path: "^src/canvas/space/", dynamic: false },
    },
    {
      name: "no-circular",
      comment: "Keine zirkulären Abhängigkeiten.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
  },
};
