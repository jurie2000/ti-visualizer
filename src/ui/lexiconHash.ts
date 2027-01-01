/** Adresse der Lexikon-Seite (#188); `#/lexikon/<Gerätetyp>` wählt den Eintrag. */
export const LEXICON_HASH = "#/lexikon";
/** Aktionen im Lexikon (#502); `#/lexikon/aktion/<Aktion>` wählt den Eintrag. */
export const ACTION_HASH = `${LEXICON_HASH}/aktion`;

/** Adresse zum gemerkten Stand (#656). */
export const lexiconHref = (tab: "komponenten" | "aktion", entry: string) =>
  [tab === "aktion" ? ACTION_HASH : LEXICON_HASH, entry]
    .filter(Boolean)
    .join("/");
