type Severity = "Fehler" | "Warnung" | "Hinweis";

/**
 * Ein Importbefund: etwas, das beim Öffnen nicht oder verändert übernommen
 * wurde, oder ein Verstoß gegen den Katalog. Nichts verschwindet ohne Befund.
 * - `Fehler`: Element entfernt (ungültig, doppelt, unbekannter Typ, kaputter Verweis)
 * - `Warnung`: Feld nicht übernommen, Regelverstoß gegen den aktiven Katalog
 * - `Hinweis`: Information (abweichende Katalogversion, geänderte Karte)
 */
export interface Finding {
  severity: Severity;
  /** Zum Gruppieren und Testen, die Anzeige nutzt `message`. */
  code:
    | "ungueltig"
    | "unbekanntesFeld"
    | "doppelteId"
    | "unbekannterTyp"
    | "typErsetzt"
    | "ipEntfallen"
    | "verbindungEntfallen"
    | "verweis"
    | "anschluss"
    | "karte"
    | "konfiguration"
    | "tokens"
    | "umgebung"
    | "regel"
    | "katalogversion"
    | "einstellungen"
    | "zeichen";
  /** Deutscher Text, nur als Text anzeigen. */
  message: string;
  /** ID des betroffenen Geräts, der Kante oder Zone (für Hervorheben), falls sie übernommen wurde. */
  ref?: string;
}

export const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Fremde Namen kürzen und Steuer-/Formatzeichen ersetzen, bevor sie in einer Meldung stehen. */
export const safe = (s: string, max = 60) =>
  s.replace(/[\p{Cc}\p{Cf}]/gu, "?").slice(0, max);

/** Steuer-, Format- (u. a. Rechts-nach-links) und Zeilentrenner-Zeichen; im Fließtext bleibt der Zeilenumbruch. */
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
/** Auch für getippte Texte (Zonenname): gleiche Reinigung wie beim Öffnen. */
export const strip = (s: string, keepNewline = false) =>
  s.replace(HIDDEN, (c) => (keepNewline && c === "\n" ? c : ""));

/** Meldet Felder in `raw`, die in `kept` fehlen (rekursiv, nur eigene Schlüssel). */
export function dropped(
  raw: unknown,
  kept: unknown,
  path: string,
  add: (f: Finding) => void,
): void {
  if (Array.isArray(raw) && Array.isArray(kept)) {
    raw.forEach((r, i) => {
      dropped(r, kept[i], `${path}[${String(i)}]`, add);
    });
  } else if (isObject(raw) && isObject(kept)) {
    for (const key of Object.keys(raw)) {
      if (Object.hasOwn(kept, key)) {
        dropped(raw[key], kept[key], `${path}.${safe(key)}`, add);
      } else {
        add({
          severity: "Warnung",
          code: "unbekanntesFeld",
          message: `Feld „${path}.${safe(key)}“ ist unbekannt und wurde nicht übernommen.`,
        });
      }
    }
  }
}
