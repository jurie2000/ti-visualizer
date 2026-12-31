# Mitwirken

## Fehler und Ideen

Lege ein [Issue](https://github.com/jurie2000/ti-visualizer/issues/new/choose) mit der passenden Vorlage an. Sicherheitslücken meldest du nicht als Issue, sondern nach [SECURITY.md](SECURITY.md).

## Pull Requests

1. Jeder Pull Request gehört zu einem Issue. Neue Funktionen brauchen dort zuerst das Label `freigegeben`.
2. Lege einen Branch `issue/<nr>-kurzname` an und nenne die Issue-Nummer im Commit.
3. Halte die Änderung klein, höchstens etwa 300 Zeilen Produktivcode ohne Tests und Katalog.
4. Fülle die Vorlage des Pull Requests aus und verweise mit `Closes #<nr>` auf das Issue.

Vor dem Pull Request müssen diese Befehle ohne Fehler laufen:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

## Fachliche Änderungen

Geräte, Verbindungen und Abläufe stehen im [Regelwerk](docu/001-ti-visualizer-baukasten/regelwerk.md) und im Katalog unter `catalog/`. Neue Einträge brauchen eine Quelle, bevorzugt eine Spezifikation der gematik. Belege sammelt [quellen.md](docu/001-ti-visualizer-baukasten/quellen.md).
